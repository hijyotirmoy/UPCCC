"""
CRM x C-Zentrix Correlation & Call Form Compliance Engine
==================================================================
1. Authenticates with Dhwani CRM & extracts all Beneficiary Survey Pivot Report forms
   for active campaigns across the date range, plus in-memory Beneficiary phone numbers.
2. Authenticates with C-Zentrix & extracts Lead Wise Detail Call Report (detailed1)
   for each date in the range (with phone number, timestamp, agent ID, duration, status).
3. Matches each C-Zentrix call to CRM form submissions by normalized 10-digit phone number
   + closest submission timestamp, deriving exact per-date Agent ID <-> Agent Name mapping.
4. Never synthesizes calls or assigns random/absent agent names.
5. STRICT PRIVACY: Zero raw customer phone numbers and zero customer personal names are stored.
6. Saves verified correlation to public/data/crm_czentrix_correlated.json.
"""

import argparse
import datetime
import json
import os
import re
import sys
import urllib.parse
from collections import Counter, defaultdict
from pathlib import Path

import requests
from bs4 import BeautifulSoup

ROOT_DIR = Path(__file__).resolve().parent.parent
OUTPUT_FILE = ROOT_DIR / "public" / "data" / "crm_czentrix_correlated.json"
DAILY_CACHE_FILE = ROOT_DIR / "public" / "data" / "crm_czentrix_daily_cache.json"
CZ_SNAPSHOT_FILE = ROOT_DIR / "public" / "data" / "czentrix_daily_latest.json"
DHWANI_SESSION_FILE = ROOT_DIR / "scripts" / ".dhwani_crm_session.json"
ACTIVE_CZ_AGENT_IDS = ("460760", "460761", "460762", "460763")
EXCLUDED_CZ_AGENT_IDS = {"460759"}

sys.path.insert(0, str(ROOT_DIR / "scripts"))
from czentrix_extractor import CZentrixExtractor  # noqa: E402


def load_env() -> dict:
    env = dict(os.environ)
    for fname in [".env.local", ".env"]:
        p = ROOT_DIR / fname
        if p.exists():
            for line in p.read_text(encoding="utf-8", errors="ignore").splitlines():
                line = line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                k, v = line.split("=", 1)
                k = k.strip()
                v = v.strip().strip('"').strip("'")
                if k not in env or not env[k]:
                    env[k] = v
    return env


def normalize_phone(raw: str) -> str:
    digits = re.sub(r"\D", "", str(raw or ""))
    if len(digits) >= 10:
        return digits[-10:]
    return ""


def normalize_agent_name(raw: str) -> str:
    cleaned = re.sub(r"\s+", " ", str(raw or "")).strip()
    if not cleaned:
        return ""
    without_id = re.sub(r"\b4607\d{2}\b", "", cleaned)
    without_id = re.sub(r"\s+", " ", without_id).strip()
    lower = without_id.lower()
    if lower in ("mohsin alam ansari", "mohsin ansari"):
        return "Mohsin Ansari"
    if lower in ("shanti priya pegu", "shanti pegu"):
        return "Shanti Priya Pegu"
    if lower == "ankita gogoi":
        return "Ankita Gogoi"
    return without_id


def parse_dt(raw: str) -> datetime.datetime | None:
    s = str(raw or "").strip()
    if not s:
        return None
    s = s.split(".")[0].strip()
    for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%dT%H:%M:%S", "%d-%m-%Y %H:%M:%S", "%Y-%m-%d %H:%M"):
        try:
            return datetime.datetime.strptime(s, fmt)
        except ValueError:
            continue
    return None


def parse_duration_sec(raw: str) -> int:
    s = str(raw or "").strip()
    parts = s.split(":")
    if len(parts) == 3:
        try:
            return int(parts[0]) * 3600 + int(parts[1]) * 60 + int(parts[2])
        except ValueError:
            return 0
    if len(parts) == 2:
        try:
            return int(parts[0]) * 60 + int(parts[1])
        except ValueError:
            return 0
    return 0


def format_seconds(seconds: int) -> str:
    seconds = max(0, int(seconds))
    h = seconds // 3600
    m = (seconds % 3600) // 60
    s = seconds % 60
    if h > 0:
        return f"{h}h {m:02d}m"
    if m > 0:
        return f"{m}m {s:02d}s"
    return f"{s}s"


def get_dhwani_session(env: dict) -> tuple[requests.Session, str]:
    base_url = env.get("DHWANI_CRM_URL", "https://xurakhya.piramalswasthya.org").rstrip("/")
    sess = requests.Session()
    sess.headers.update({"User-Agent": "Mozilla/5.0", "Accept": "application/json"})

    if DHWANI_SESSION_FILE.exists():
        try:
            sdata = json.loads(DHWANI_SESSION_FILE.read_text(encoding="utf-8"))
            for k, v in (sdata.get("cookies") or {}).items():
                sess.cookies.set(k, v)
            chk = sess.get(f"{base_url}/api/method/frappe.auth.get_logged_user", timeout=10)
            if chk.ok and chk.json().get("message") and chk.json().get("message") != "Guest":
                return sess, base_url
        except Exception:
            pass

    usr = env.get("DHWANI_CRM_USERNAME", "")
    pwd = env.get("DHWANI_CRM_PASSWORD", "")
    if not usr or not pwd:
        raise RuntimeError("Dhwani CRM credentials missing in environment.")

    resp = sess.post(
        f"{base_url}/api/method/login",
        data={"usr": usr, "pwd": pwd},
        timeout=15,
    )
    if not resp.ok:
        raise RuntimeError(f"Dhwani CRM login failed ({resp.status_code})")
    return sess, base_url


def fetch_crm_forms_with_phones(sess: requests.Session, base_url: str, start_date: str, end_date: str) -> list[dict]:
    """Step 1: Fetch all CRM report forms + in-memory Beneficiary phone numbers."""
    camp_resp = sess.get(
        f"{base_url}/api/method/frappe.desk.search.search_link?txt=&doctype=Crm%20Campaign&page_length=100",
        timeout=20,
    )
    campaigns = []
    if camp_resp.ok:
        for item in camp_resp.json().get("message") or []:
            if item.get("value"):
                campaigns.append(item["value"])

    all_forms = []
    seen_keys = set()
    beneficiary_ids = set()

    for camp_id in campaigns:
        try:
            r = sess.post(
                f"{base_url}/api/method/frappe.desk.query_report.run",
                data={
                    "report_name": "Beneficiary Survey Pivot Report",
                    "ignore_prepared_report": "1",
                    "filters": json.dumps({
                        "campaign": camp_id,
                        "from_date": start_date,
                        "to_date": end_date,
                    }),
                },
                timeout=30,
            )
            if not r.ok:
                continue
            rows = (r.json().get("message") or {}).get("result") or []
            for row in rows:
                if not isinstance(row, dict):
                    continue
                sub_dt_str = str(row.get("submission_date") or "").strip()
                sub_dt = parse_dt(sub_dt_str)
                if not sub_dt:
                    continue
                d_str = sub_dt.strftime("%Y-%m-%d")
                if d_str < start_date or d_str > end_date:
                    continue
                ben_id = str(row.get("beneficiary") or "").strip()
                ag_name = str(row.get("agent_name") or "").strip()
                sf_name = str(row.get("survey_form") or "").strip()
                ct = str(row.get("ir") or "").strip()
                key = f"{sub_dt_str}|{camp_id}|{sf_name}|{ag_name}|{ben_id}"
                if key in seen_keys:
                    continue
                seen_keys.add(key)
                if ben_id:
                    beneficiary_ids.add(ben_id)
                all_forms.append({
                    "beneficiary_id": ben_id,
                    "agent_name": ag_name,
                    "survey_form": sf_name,
                    "call_type": ct,
                    "submission_date": sub_dt_str,
                    "sub_dt": sub_dt,
                    "date": d_str,
                    "phone": "",
                })
        except Exception as exc:
            print(f"[Correlator] Warning fetching CRM pivot for {camp_id}: {exc}")

    # Batch-fetch phone_number for all beneficiary IDs (in-memory only, 50 per GET to avoid URL length limits)
    phone_map: dict[str, str] = {}
    ben_list = sorted(beneficiary_ids)
    batch_size = 50
    for i in range(0, len(ben_list), batch_size):
        chunk = ben_list[i : i + batch_size]
        try:
            fields_q = urllib.parse.quote(json.dumps(["name", "phone_number"]))
            filters_q = urllib.parse.quote(json.dumps([["name", "in", chunk]]))
            resp = sess.get(
                f"{base_url}/api/resource/Beneficiary?fields={fields_q}&filters={filters_q}&limit_page_length={batch_size}",
                timeout=20,
            )
            if resp.ok:
                for doc in resp.json().get("data") or []:
                    norm = normalize_phone(doc.get("phone_number", ""))
                    if norm:
                        phone_map[str(doc["name"])] = norm
        except Exception as exc:
            print(f"[Correlator] Warning batch-fetching Beneficiary phones: {exc}")

    for f in all_forms:
        f["phone"] = phone_map.get(f["beneficiary_id"], "")

    return all_forms


def fetch_czentrix_calls_for_date(ext: CZentrixExtractor, date_str: str) -> list[dict]:
    """Step 2: Fetch ALL per-call logs for a date from C-Zentrix Detailed Call Report per agent ID."""
    calls = []
    seen_call_keys = set()

    fields_detail = [
        "ifnull(agent_name,'') as agent_name#tvt#Agent Name",
        "ifnull(agent_id,'') as agent_id#tvt#Agent ID",
        "ifnull(cust_ph_no,'') as custphno#tvt#Customer Ph No",
        "ifnull(convert_tz(call_start_date_time,timeDiff,if('$defTZ'= 1,timeDiff,'$timeDiffCamp')),'0000-00-00 00:00:00')#tvt#Date Time",
        "ifnull(if(dialer_type!='AUTODIAL',sec_to_time(call_duration),'00:00:00'),'00:00:00')#tvt#Agent Duration",
        "ifnull(dialer_type,'')#tvt#Call Type",
        "ifnull(campaign_type,'')#tvt#Orientation Type",
        "ifnull(call_status_disposition,'') as call_status_disposition#tvt#Call Status",
        "ifnull(sec_to_time(wrapup_time),'00:00:00')#tvt#Wrapup Time",
    ]

    def parse_page_html(html_text: str):
        soup = BeautifulSoup(html_text, "html.parser")
        target_table = None
        for t in soup.find_all("table"):
            if t.find("table"):
                continue
            rows = t.find_all("tr")
            if len(rows) > 1:
                hdr = [c.get_text(strip=True) for c in rows[0].find_all(["th", "td"])]
                if "Agent ID" in hdr and "Customer Ph No" in hdr and "Date Time" in hdr:
                    target_table = (hdr, rows[1:])
                    break
        if not target_table:
            return

        hdr, data_rows = target_table
        col_idx = {h: idx for idx, h in enumerate(hdr)}

        def get_val(vals: list[str], col_name: str, fallback_idx: int | None = None) -> str:
            idx = col_idx.get(col_name)
            if idx is not None and idx < len(vals):
                return vals[idx].strip()
            if fallback_idx is not None and fallback_idx < len(vals):
                return vals[fallback_idx].strip()
            return ""

        for tr in data_rows:
            vals = [td.get_text(strip=True) for td in tr.find_all("td")]
            if len(vals) < 7:
                continue

            ag_id = get_val(vals, "Agent ID")
            if not ag_id or not re.match(r"^\d{4,8}$", ag_id):
                continue

            raw_dt = get_val(vals, "Date Time")
            raw_phone = get_val(vals, "Customer Ph No")
            raw_dur = get_val(vals, "Agent Duration")
            raw_type = get_val(vals, "Call Type")
            raw_orient = get_val(vals, "Orientation Type")
            # Call Status column header is sometimes blank in C-Zentrix HTML (index 7)
            raw_status = get_val(vals, "Call Status", 7)
            raw_wrap = get_val(vals, "Wrapup Time")

            phone_10 = normalize_phone(raw_phone)
            if not phone_10:
                continue

            dt_obj = parse_dt(raw_dt)
            if not dt_obj:
                continue

            dur_sec = parse_duration_sec(raw_dur)
            wrap_sec = parse_duration_sec(raw_wrap)
            handling_sec = dur_sec + wrap_sec

            orient_up = raw_orient.upper()
            if "INBOUND" in orient_up:
                orientation = "INBOUND"
            elif "OUTBOUND" in orient_up:
                orientation = "OUTBOUND"
            else:
                orientation = "INBOUND" if "PROGRESSIVE" in raw_type.upper() else "OUTBOUND"

            dedup_key = f"{ag_id}|{raw_dt}|{phone_10}|{orientation}|{raw_type}"
            if dedup_key in seen_call_keys:
                continue
            seen_call_keys.add(dedup_key)

            calls.append({
                "call_id": f"{ag_id}_{raw_dt}_{phone_10[-4:]}",
                "agent_id": ag_id,
                "date": date_str,
                "date_time": dt_obj.strftime("%Y-%m-%d %H:%M:%S"),
                "dt_obj": dt_obj,
                "duration_str": raw_dur or "00:00:00",
                "duration_sec": dur_sec,
                "wrap_sec": wrap_sec,
                "handling_sec": handling_sec,
                "call_type": raw_type or ("PROGRESSIVE" if orientation == "INBOUND" else "PREVIEW"),
                "orientation": orientation,
                "status": raw_status.lower() if raw_status else ("answered" if dur_sec > 0 else "not_answered"),
                "phone": phone_10,
            })

    def post_detailed(agent_filter: str, camp_type: str = "ALL", dialer_type: str = "ALL", page: int = 1) -> str:
        payload = {
            "startdate": date_str,
            "enddate": date_str,
            "campaign": "Array",
            "campaign[]": f"1273,{ext.campaign}",
            "campaign_type": camp_type,
            "dialer_type": dialer_type,
            "list": "ALL",
            "agent": agent_filter,
            "disposition": "ALL",
            "detailed_x": "15",
            "detailed_y": "15",
            "escapesave": "1",
            "fieldsDetail[]": fields_detail,
            "detailReport": "save",
        }
        if page > 1:
            payload["page"] = str(page)
        r = ext.session.post(f"{ext.base_url}/adminui.php?reportUI", data=payload, timeout=45)
        return r.text if r.ok else ""

    def fetch_all_pages(agent_filter: str, camp_type: str, dialer_type: str):
        import html as html_lib
        first_html = post_detailed(agent_filter, camp_type, dialer_type, 1)
        if not first_html:
            return
        parse_page_html(first_html)
        m_q = re.search(r'name="query"\s+value="([^"]+)"', first_html, re.I)
        if not m_q:
            return
        m_fh = re.search(r'name="field_headings"\s+value="([^"]+)"', first_html, re.I)
        query_val = html_lib.unescape(m_q.group(1))
        fh_val = html_lib.unescape(m_fh.group(1)) if m_fh else "Agent Name,Agent ID,Customer Ph No,Date Time,Agent Duration,Call Type,Orientation Type,Call Status,Wrapup Time"
        cur_html = first_html
        for page in range(2, 16):
            if f"SUBMIT_PAGINATION(document.paginationFRM1,'{page}')" not in cur_html:
                break
            r = ext.session.post(
                f"{ext.base_url}/adminui.php?reportUI",
                data={
                    "UrlQuery": "reportUI",
                    "startdate": date_str,
                    "enddate": date_str,
                    "campaign": "Array",
                    "campaign[]": f"1273,{ext.campaign}",
                    "campaign_type": camp_type,
                    "dialer_type": dialer_type,
                    "list": "ALL",
                    "agent": agent_filter,
                    "disposition": "ALL",
                    "escapesave": "1",
                    "page": str(page),
                    "query": query_val,
                    "field_headings": fh_val,
                },
                timeout=45,
            )
            p_html = r.text if r.ok else ""
            if not p_html:
                break
            parse_page_html(p_html)
            cur_html = p_html

    for aid in ACTIVE_CZ_AGENT_IDS:
        html = post_detailed(aid, "ALL", "ALL", 1)
        if not html:
            continue
        if "SUBMIT_PAGINATION" in html:
            for ctype in ("INBOUND", "OUTBOUND"):
                sub_html = post_detailed(aid, ctype, "ALL", 1)
                if not sub_html:
                    continue
                if "SUBMIT_PAGINATION" in sub_html:
                    for dtype in ("PROGRESSIVE", "PREVIEW", "AUTODIAL", "MANUAL"):
                        fetch_all_pages(aid, ctype, dtype)
                else:
                    parse_page_html(sub_html)
        else:
            parse_page_html(html)

    return calls


def fetch_agent_summary_for_date(ext: CZentrixExtractor, date_str: str) -> list[dict]:
    """Fetch C-Zentrix Agent State Detailed Analysis (agent_summary_report) for a date."""
    out = []
    try:
        r = ext.session.post(
            f"{ext.base_url}/adminui.php?reportUI",
            data={
                "startdate": date_str,
                "enddate": date_str,
                "campaign[]": ext.campaign,
                "campaign_type": "ALL",
                "dialer_type": "ALL",
                "list": "ALL",
                "agent": "ALL",
                "disposition": "ALL",
                "agent_summary_report.x": "15",
                "agent_summary_report.y": "15",
            },
            timeout=30,
        )
        if not r.ok:
            return out
        soup = BeautifulSoup(r.text, "html.parser")
        for t in soup.find_all("table"):
            if t.find("table"):
                continue
            rows = t.find_all("tr")
            if len(rows) > 1:
                hdr = [c.get_text(strip=True) for c in rows[0].find_all(["th", "td"])]
                if "Agent ID" in hdr and "Total Calls" in hdr:
                    for tr in rows[1:]:
                        vals = [td.get_text(strip=True) for td in tr.find_all("td")]
                        if len(vals) < 26:
                            continue
                        ag_id = vals[1].strip()
                        if not re.match(r"^\d{4,8}$", ag_id) or ag_id in EXCLUDED_CZ_AGENT_IDS:
                            continue
                        tot = int(vals[4]) if vals[4].isdigit() else 0
                        fail = int(vals[5]) if vals[5].isdigit() else 0
                        prev = int(vals[6]) if vals[6].isdigit() else 0
                        prog = int(vals[7]) if vals[7].isdigit() else 0
                        avg_talk_str = vals[13] if vals[13] and "-" not in vals[13] else "00:00:00"
                        act_talk_str = vals[15] if vals[15] and "-" not in vals[15] else "00:00:00"
                        handled_str = vals[20] if len(vals) > 20 and vals[20] and "-" not in vals[20] else "00:00:00"
                        wrap_str = vals[23] if len(vals) > 23 and vals[23] and "-" not in vals[23] else "00:00:00"
                        login_str = vals[25] if vals[25] and "-" not in vals[25] else "00:00:00"
                        idle_str = vals[26] if len(vals) > 26 and vals[26] and "-" not in vals[26] else "00:00:00"
                        aux_str = vals[27] if len(vals) > 27 and vals[27] and "-" not in vals[27] else "00:00:00"
                        out.append({
                            "date": date_str,
                            "agent_id": ag_id,
                            "total_calls": tot,
                            "total_calls_fail": fail,
                            "calls_ans_preview": prev,
                            "calls_ans_progressive": prog,
                            "avg_talk_sec": parse_duration_sec(avg_talk_str),
                            "actual_talk_sec": parse_duration_sec(act_talk_str),
                            "call_handled_sec": parse_duration_sec(handled_str),
                            "wrap_sec": parse_duration_sec(wrap_str),
                            "total_login_sec": parse_duration_sec(login_str),
                            "idle_sec": parse_duration_sec(idle_str),
                            "aux_sec": parse_duration_sec(aux_str),
                        })
                    break
    except Exception as exc:
        print(f"[Correlator] Warning fetching agent_summary_report for {date_str}: {exc}")
    return out


class CrmCzentrixCorrelator:
    def __init__(self, start_date: str | None = None, end_date: str | None = None, force: bool = False):
        self.env = load_env()
        today_str = datetime.date.today().strftime("%Y-%m-%d")
        self.end_date = end_date or today_str
        # Default to today if not specified
        self.start_date = start_date or today_str
        self.force = force

    def correlate(self):
        print(f"[{datetime.datetime.now().strftime('%H:%M:%S')}] Starting Phone+Time CRM <-> C-Zentrix correlation ({self.start_date} to {self.end_date})...")
        today_str = datetime.date.today().strftime("%Y-%m-%d")

        # Load persistent daily cache (past finalized days are saved; today is always extracted live)
        daily_cache: dict[str, dict] = {}
        if DAILY_CACHE_FILE.exists():
            try:
                raw_cache = json.loads(DAILY_CACHE_FILE.read_text(encoding="utf-8"))
                for d_key, d_val in (raw_cache.get("days") or {}).items():
                    if isinstance(d_val, dict):
                        daily_cache[d_key] = {
                            "calls": [
                                c for c in (d_val.get("calls") or [])
                                if str(c.get("agent_id", "")) not in EXCLUDED_CZ_AGENT_IDS
                            ],
                            "id_summary": {
                                k: v for k, v in (d_val.get("id_summary") or {}).items()
                                if k not in EXCLUDED_CZ_AGENT_IDS
                            },
                            "crm_by_agent": d_val.get("crm_by_agent") or {},
                            "synced_at": d_val.get("synced_at", ""),
                            "finalized": bool(d_val.get("finalized", False)),
                        }
            except Exception:
                daily_cache = {}

        start_dt = datetime.datetime.strptime(self.start_date, "%Y-%m-%d").date()
        end_dt = datetime.datetime.strptime(self.end_date, "%Y-%m-%d").date()
        date_list: list[str] = []
        cur = start_dt
        while cur <= end_dt:
            date_list.append(cur.strftime("%Y-%m-%d"))
            cur += datetime.timedelta(days=1)

        dates_to_fetch: list[str] = []
        for d_str in date_list:
            entry = daily_cache.get(d_str)
            is_past = d_str < today_str
            if not self.force and is_past and entry and entry.get("finalized") and len(entry.get("calls", [])) > 0 and "crm_by_agent" in entry and len(entry.get("crm_by_agent") or {}) > 0:
                continue
            dates_to_fetch.append(d_str)

        total_crm_surveys = 0
        if dates_to_fetch:
            fetch_min, fetch_max = min(dates_to_fetch), max(dates_to_fetch)
            # 1. CRM Reports -> Extract all forms + phone numbers FIRST for dates_to_fetch
            crm_sess, crm_base = get_dhwani_session(self.env)
            crm_forms = fetch_crm_forms_with_phones(crm_sess, crm_base, fetch_min, fetch_max)
            total_crm_surveys = len(crm_forms)
            print(f"[{datetime.datetime.now().strftime('%H:%M:%S')}] ✓ Extracted {len(crm_forms)} CRM report forms ({fetch_min} -> {fetch_max}).")

            forms_by_phone: dict[str, list[dict]] = defaultdict(list)
            crm_by_day_agent: dict[str, dict[str, dict]] = defaultdict(dict)
            for f in crm_forms:
                if f["phone"]:
                    forms_by_phone[f["phone"]].append(f)
                ag_clean = re.sub(r"\s+", " ", str(f.get("agent_name") or "")).strip()
                if ag_clean:
                    ag_key = ag_clean.lower()
                    d_f = f["date"]
                    if ag_key not in crm_by_day_agent[d_f]:
                        crm_by_day_agent[d_f][ag_key] = {
                            "agent_name": ag_clean,
                            "total_calls": 0,
                            "inbound": 0,
                            "outbound": 0,
                        }
                    st_f = crm_by_day_agent[d_f][ag_key]
                    st_f["total_calls"] += 1
                    ct_low = str(f.get("call_type") or "").strip().lower()
                    if "in" in ct_low and "out" not in ct_low:
                        st_f["inbound"] += 1
                    else:
                        st_f["outbound"] += 1

            # 2. C-Zentrix -> Extract real calls for dates_to_fetch (strictly up to current sync time)
            now_local = datetime.datetime.now()
            ext = CZentrixExtractor(
                self.env.get("CZENTRIX_BASE_URL", "https://admin.c-zentrixcloud.com"),
                self.env.get("CZENTRIX_USERNAME", ""),
                self.env.get("CZENTRIX_PASSWORD", ""),
                self.env.get("CZENTRIX_CAMPAIGN", "Piramal_ESIC"),
            )
            ext.login()

            fetched_calls: list[dict] = []
            fetched_day_id_summary: dict[str, dict[str, dict]] = defaultdict(dict)
            for d_str in dates_to_fetch:
                day_calls = fetch_czentrix_calls_for_date(ext, d_str)
                for c in day_calls:
                    if c["agent_id"] in EXCLUDED_CZ_AGENT_IDS:
                        continue
                    if c["dt_obj"] <= now_local:
                        fetched_calls.append(c)
                for row in fetch_agent_summary_for_date(ext, d_str):
                    aid = row["agent_id"]
                    if aid not in EXCLUDED_CZ_AGENT_IDS:
                        fetched_day_id_summary[d_str][aid] = row

            print(f"[{datetime.datetime.now().strftime('%H:%M:%S')}] ✓ Extracted {len(fetched_calls)} C-Zentrix calls across {len(dates_to_fetch)} dates (cutoff <= {now_local.strftime('%Y-%m-%d %H:%M:%S')}).")

            # 3. Shift-Aware Phone + Time Correlation on fetched_calls
            per_shift_votes: dict[tuple[str, str, str], Counter] = defaultdict(Counter)
            per_shift_anchors: dict[tuple[str, str, str], list[tuple[datetime.datetime, str]]] = defaultdict(list)

            for call in fetched_calls:
                call["match_status"] = "MISSED_FORM"
                call["crm_form_filled"] = False
                call["agent_name"] = ""
                call["form_name"] = ""
                call["shift"] = "morning" if call["dt_obj"].hour < 13 else "evening"

            candidate_pairs = []
            for c_idx, call in enumerate(fetched_calls):
                if call["status"].lower() != "answered":
                    continue
                phone = call["phone"]
                c_dt = call["dt_obj"]
                for f in forms_by_phone.get(phone, []):
                    diff_sec = abs((f["sub_dt"] - c_dt).total_seconds())
                    if f["date"] == call["date"] or diff_sec <= 7200:
                        penalty = 0 if f["sub_dt"] >= c_dt - datetime.timedelta(minutes=5) else 1800
                        candidate_pairs.append((diff_sec + penalty, c_idx, id(f), f))

            candidate_pairs.sort(key=lambda x: x[0])

            # Stage 1A: Initial greedy match to discover each (date, shift, agent_id)'s dominant shift owner
            init_used_calls = set()
            init_used_forms = set()
            init_shift_votes: dict[tuple[str, str, str], Counter] = defaultdict(Counter)
            for _, c_idx, f_uid, form in candidate_pairs:
                if c_idx in init_used_calls or f_uid in init_used_forms:
                    continue
                init_used_calls.add(c_idx)
                init_used_forms.add(f_uid)
                call = fetched_calls[c_idx]
                ag_clean = re.sub(r"\s+", " ", str(form["agent_name"] or "")).strip()
                if ag_clean:
                    init_shift_votes[(call["date"], call["shift"], call["agent_id"])][ag_clean] += 1

            shift_dom_owner: dict[tuple[str, str, str], str] = {}
            for (d_str, sh, aid), cnt in init_shift_votes.items():
                top_ag, top_n = cnt.most_common(1)[0]
                if top_n >= 2:
                    shift_dom_owner[(d_str, sh, aid)] = top_ag

            # Stage 1B: Final greedy match preventing stray cross-ID phone collisions from assigning wrong CZ IDs
            used_calls = set()
            used_forms = set()
            for _, c_idx, f_uid, form in candidate_pairs:
                if c_idx in used_calls or f_uid in used_forms:
                    continue
                call = fetched_calls[c_idx]
                ag_clean = normalize_agent_name(form["agent_name"])
                dom = shift_dom_owner.get((call["date"], call["shift"], call["agent_id"]))
                ag_votes_on_this_id = init_shift_votes[(call["date"], call["shift"], call["agent_id"])].get(ag_clean, 0)
                if dom and ag_clean and ag_clean != dom and ag_votes_on_this_id < 2:
                    continue
                used_calls.add(c_idx)
                used_forms.add(f_uid)
                call["match_status"] = "MATCHED"
                call["crm_form_filled"] = True
                call["agent_name"] = ag_clean
                call["form_name"] = form["survey_form"]
                if ag_clean:
                    per_shift_votes[(call["date"], call["shift"], call["agent_id"])][ag_clean] += 1
                    per_shift_anchors[(call["date"], call["shift"], call["agent_id"])].append((call["dt_obj"], ag_clean))

            # Chronological nearest-anchor handover attribution per (date, agent_id)
            anchors_by_date_id: dict[tuple[str, str], list[tuple[datetime.datetime, str]]] = defaultdict(list)
            for call in fetched_calls:
                if call["agent_name"]:
                    anchors_by_date_id[(call["date"], call["agent_id"])].append((call["dt_obj"], call["agent_name"]))
            for anchors in anchors_by_date_id.values():
                anchors.sort(key=lambda x: x[0])

            for call in fetched_calls:
                if not call["agent_name"]:
                    anchors = anchors_by_date_id.get((call["date"], call["agent_id"]))
                    if anchors:
                        prev_a = None
                        next_a = None
                        for dt_a, ag_a in anchors:
                            if dt_a <= call["dt_obj"]:
                                prev_a = (dt_a, ag_a)
                            elif next_a is None:
                                next_a = (dt_a, ag_a)
                                break
                        if prev_a and next_a:
                            if prev_a[1] == next_a[1] or (call["dt_obj"] - prev_a[0]) <= (next_a[0] - call["dt_obj"]):
                                call["agent_name"] = prev_a[1]
                            else:
                                call["agent_name"] = next_a[1]
                        elif prev_a:
                            call["agent_name"] = prev_a[1]
                        elif next_a:
                            call["agent_name"] = next_a[1]
                    else:
                        call["agent_name"] = f"Unassigned (ID #{call['agent_id']})"

            # Persist each fetched date into daily_cache (without raw PII)
            sync_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()
            for d_str in dates_to_fetch:
                day_sanitized = []
                for c in sorted((x for x in fetched_calls if x["date"] == d_str), key=lambda x: x["date_time"], reverse=True):
                    day_sanitized.append({
                        "call_id": c["call_id"],
                        "agent_id": c["agent_id"],
                        "agent_name": c["agent_name"],
                        "date": c["date"],
                        "date_time": c["date_time"],
                        "duration_str": c["duration_str"],
                        "duration_sec": c["duration_sec"],
                        "wrap_sec": c.get("wrap_sec", 0),
                        "handling_sec": c.get("handling_sec", c["duration_sec"]),
                        "call_type": c["call_type"],
                        "orientation": c["orientation"],
                        "status": c["status"],
                        "match_status": c["match_status"],
                        "crm_form_filled": c["crm_form_filled"],
                        "form_name": c["form_name"],
                    })
                daily_cache[d_str] = {
                    "calls": day_sanitized,
                    "id_summary": fetched_day_id_summary.get(d_str, {}),
                    "crm_by_agent": crm_by_day_agent.get(d_str, {}),
                    "synced_at": sync_iso,
                    "finalized": d_str < today_str,
                }

            DAILY_CACHE_FILE.parent.mkdir(parents=True, exist_ok=True)
            DAILY_CACHE_FILE.write_text(
                json.dumps({"sync_time": sync_iso, "days": dict(sorted(daily_cache.items()))}),
                encoding="utf-8",
            )
        else:
            print(f"[{datetime.datetime.now().strftime('%H:%M:%S')}] ✓ Using saved daily cache for {self.start_date} -> {self.end_date}.")

        # Assemble ALL saved dates from daily_cache so syncing one date never erases other dates
        all_cached_dates = sorted(daily_cache.keys())
        sanitized_calls: list[dict] = []
        id_summary_accum: dict[str, dict] = {}
        day_id_summary: dict[tuple[str, str], dict] = {}
        global_id_votes: dict[str, Counter] = defaultdict(Counter)

        for d_str in all_cached_dates:
            entry = daily_cache.get(d_str)
            if not entry:
                continue
            for c in entry.get("calls", []):
                if str(c.get("agent_id", "")) in EXCLUDED_CZ_AGENT_IDS:
                    continue
                sanitized_calls.append(c)
                if c.get("crm_form_filled") and c.get("agent_name") and not c["agent_name"].startswith("Unassigned"):
                    global_id_votes[c["agent_id"]][c["agent_name"]] += 1
            for aid, row in (entry.get("id_summary") or {}).items():
                if aid in EXCLUDED_CZ_AGENT_IDS:
                    continue
                day_id_summary[(d_str, aid)] = row
                if aid not in id_summary_accum:
                    id_summary_accum[aid] = {
                        "agent_id": aid,
                        "total_calls": 0,
                        "total_calls_fail": 0,
                        "calls_ans_preview": 0,
                        "calls_ans_progressive": 0,
                        "actual_talk_sec": 0,
                        "total_login_sec": 0,
                    }
                acc = id_summary_accum[aid]
                acc["total_calls"] += row.get("total_calls", 0)
                acc["total_calls_fail"] += row.get("total_calls_fail", 0)
                acc["calls_ans_preview"] += row.get("calls_ans_preview", 0)
                acc["calls_ans_progressive"] += row.get("calls_ans_progressive", 0)
                acc["actual_talk_sec"] += row.get("actual_talk_sec", 0)
                acc["total_login_sec"] += row.get("total_login_sec", 0)

        sanitized_calls.sort(key=lambda x: x["date_time"], reverse=True)

        # Build verified agent_id_mapping (most recent verified mapping per ID)
        agent_id_mapping: dict[str, str] = {}
        for ag_id, cnt in global_id_votes.items():
            if cnt:
                agent_id_mapping[ag_id] = cnt.most_common(1)[0][0]

        # 4. Aggregate Agent Metrics (only agents who actually have calls!)
        agent_map: dict[str, dict] = {}
        for c in sanitized_calls:
            raw_name = c["agent_name"].strip()
            key = raw_name if raw_name else f"_unassigned_{c['agent_id']}"
            if key not in agent_map:
                agent_map[key] = {
                    "agent_name": raw_name,
                    "czentrix_ids": set(),
                    "total_calls": 0,
                    "inbound_calls": 0,
                    "outbound_calls": 0,
                    "forms_filled": 0,
                    "missed_forms": 0,
                    "total_duration_sec": 0,
                    "answered_calls": 0,
                    "last_call_time": "",
                }
            st = agent_map[key]
            st["czentrix_ids"].add(c["agent_id"])
            st["total_calls"] += 1
            if c["orientation"] == "INBOUND":
                st["inbound_calls"] += 1
            else:
                st["outbound_calls"] += 1
            if c["crm_form_filled"]:
                st["forms_filled"] += 1
            else:
                st["missed_forms"] += 1
            if c["duration_sec"] > 0 or c["status"] == "answered":
                st["answered_calls"] += 1
            st["total_duration_sec"] += c["duration_sec"]
            if c["date_time"] > st["last_call_time"]:
                st["last_call_time"] = c["date_time"]

        agents_list = []
        for st in agent_map.values():
            tot = st["total_calls"]
            comp = round((st["forms_filled"] / tot) * 100, 1) if tot > 0 else 0.0
            avg_sec = round(st["total_duration_sec"] / tot) if tot > 0 else 0
            agents_list.append({
                "agent_name": st["agent_name"],
                "czentrix_ids": sorted(st["czentrix_ids"]),
                "total_calls": tot,
                "inbound_calls": st["inbound_calls"],
                "outbound_calls": st["outbound_calls"],
                "forms_filled": st["forms_filled"],
                "missed_forms": st["missed_forms"],
                "form_compliance_pct": comp,
                "total_duration_sec": st["total_duration_sec"],
                "total_duration_formatted": format_seconds(st["total_duration_sec"]),
                "avg_duration_sec": avg_sec,
                "avg_duration_formatted": format_seconds(avg_sec),
                "answered_calls": st["answered_calls"],
                "last_call_time": st["last_call_time"],
            })

        agents_list.sort(key=lambda x: (0 if x["agent_name"] else 1, -x["total_calls"]))

        tot_calls = len(sanitized_calls)
        tot_in = sum(1 for c in sanitized_calls if c["orientation"] == "INBOUND")
        tot_out = tot_calls - tot_in
        tot_forms = sum(1 for c in sanitized_calls if c["crm_form_filled"])
        tot_missed = tot_calls - tot_forms
        tot_dur = sum(c["duration_sec"] for c in sanitized_calls)

        czentrix_id_summary = []
        for aid in sorted(id_summary_accum.keys()):
            acc = id_summary_accum[aid]
            ans_tot = acc["calls_ans_preview"] + acc["calls_ans_progressive"]
            avg_talk_sec = round(acc["actual_talk_sec"] / ans_tot) if ans_tot > 0 else 0
            czentrix_id_summary.append({
                "agent_id": aid,
                "agent_name": agent_id_mapping.get(aid, ""),
                "total_calls": acc["total_calls"],
                "total_calls_fail": acc["total_calls_fail"],
                "calls_ans_preview": acc["calls_ans_preview"],
                "calls_ans_progressive": acc["calls_ans_progressive"],
                "avg_talk_time": format_seconds(avg_talk_sec),
                "actual_talk_time": format_seconds(acc["actual_talk_sec"]),
                "total_login_time": format_seconds(acc["total_login_sec"]),
            })

        # 4B. Shift-Attributed Per-Agent C-Zentrix Analytics (with Handling/Talk/Free/Break/Wrap)
        day_id_call_counts: dict[tuple[str, str], int] = Counter(
            (c.get("date") or c["date_time"][:10], c["agent_id"]) for c in sanitized_calls
        )
        ag_cz_map: dict[str, dict] = {}
        for c in sanitized_calls:
            ag_name = c["agent_name"]
            c_date = c.get("date") or c["date_time"][:10]
            if ag_name not in ag_cz_map:
                ag_cz_map[ag_name] = {
                    "agent_name": ag_name,
                    "czentrix_ids": set(),
                    "dates": set(),
                    "total_calls": 0,
                    "connected_calls": 0,
                    "outbound_dialed": 0,
                    "outbound_connected": 0,
                    "inbound_recv": 0,
                    "inbound_answered": 0,
                    "missing_forms": 0,
                    "total_talk_sec": 0,
                    "total_handling_sec": 0,
                    "total_wrap_sec": 0,
                    "day_id_shares": Counter(),
                }
            st = ag_cz_map[ag_name]
            st["czentrix_ids"].add(c["agent_id"])
            st["dates"].add(c_date)
            st["total_calls"] += 1
            st["day_id_shares"][(c_date, c["agent_id"])] += 1
            is_conn = c["status"].lower() == "answered"
            if is_conn:
                st["connected_calls"] += 1
                if not c.get("crm_form_filled"):
                    st["missing_forms"] += 1
            if c["orientation"] == "INBOUND":
                st["inbound_recv"] += 1
                if is_conn:
                    st["inbound_answered"] += 1
            else:
                st["outbound_dialed"] += 1
                if is_conn:
                    st["outbound_connected"] += 1
            if is_conn:
                st["total_talk_sec"] += c["duration_sec"]
                st["total_handling_sec"] += c.get("handling_sec", c["duration_sec"])
            st["total_wrap_sec"] += c.get("wrap_sec", 0)

        agent_czentrix_analytics = []
        for st in ag_cz_map.values():
            tot = st["total_calls"]
            conn = st["connected_calls"]
            days_cnt = max(1, len(st["dates"]))
            free_sec = 0
            break_sec = 0
            wrap_from_summary = 0
            for (d_str, aid), ag_cnt in st["day_id_shares"].items():
                tot_for_day_id = max(1, day_id_call_counts.get((d_str, aid), 1))
                ratio = ag_cnt / tot_for_day_id
                row_sum = day_id_summary.get((d_str, aid))
                if row_sum:
                    free_sec += round(row_sum.get("idle_sec", 0) * ratio)
                    break_sec += round(row_sum.get("aux_sec", 0) * ratio)
                    wrap_from_summary += round(row_sum.get("wrap_sec", 0) * ratio)

            tot_wrap = st["total_wrap_sec"] if st["total_wrap_sec"] > 0 else wrap_from_summary
            agent_czentrix_analytics.append({
                "agent_name": st["agent_name"],
                "czentrix_ids": sorted(st["czentrix_ids"]),
                "active_days": days_cnt,
                "total_calls": tot,
                "connected_calls": conn,
                "connect_rate": round((conn / tot) * 100, 1) if tot > 0 else 0.0,
                "outbound_dialed": st["outbound_dialed"],
                "outbound_connected": st["outbound_connected"],
                "inbound_recv": st["inbound_recv"],
                "inbound_answered": st["inbound_answered"],
                "missing_forms": st["missing_forms"],
                "total_handling_sec": st["total_handling_sec"],
                "total_talk_sec": st["total_talk_sec"],
                "avg_talk_sec": round(st["total_talk_sec"] / conn) if conn > 0 else 0,
                "avg_handling_sec": round(st["total_handling_sec"] / conn) if conn > 0 else 0,
                "avg_daily_talk_sec": round(st["total_talk_sec"] / days_cnt),
                "avg_daily_free_sec": round(free_sec / days_cnt),
                "avg_daily_break_sec": round(break_sec / days_cnt),
                "avg_daily_wrap_sec": round(tot_wrap / days_cnt),
            })

        agent_czentrix_analytics.sort(
            key=lambda x: (1 if x["agent_name"].startswith("Unassigned") else 0, -x["total_calls"])
        )

        payload = {
            "sync_time": datetime.datetime.now(datetime.timezone.utc).isoformat(),
            "date_range": {
                "start_date": all_cached_dates[0] if all_cached_dates else self.start_date,
                "end_date": all_cached_dates[-1] if all_cached_dates else self.end_date,
            },
            "summary": {
                "total_calls": tot_calls,
                "inbound_calls": tot_in,
                "outbound_calls": tot_out,
                "forms_filled": tot_forms,
                "missed_forms": tot_missed,
                "form_compliance_pct": round((tot_forms / tot_calls) * 100, 1) if tot_calls > 0 else 0.0,
                "active_agents": len(agents_list),
                "total_duration_sec": tot_dur,
                "total_duration_formatted": format_seconds(tot_dur),
                "avg_duration_sec": round(tot_dur / tot_calls) if tot_calls > 0 else 0,
                "avg_duration_formatted": format_seconds(round(tot_dur / tot_calls) if tot_calls > 0 else 0),
            },
            "agent_id_mapping": agent_id_mapping,
            "czentrix_id_summary": czentrix_id_summary,
            "agent_czentrix_analytics": agent_czentrix_analytics,
            "agents": agents_list,
            "calls": sanitized_calls,
            "total_crm_surveys": total_crm_surveys,
        }

        OUTPUT_FILE.parent.mkdir(parents=True, exist_ok=True)
        OUTPUT_FILE.write_text(json.dumps(payload), encoding="utf-8")
        print(f"[{datetime.datetime.now().strftime('%H:%M:%S')}] ✓ Saved verified Phone+Time correlation to {OUTPUT_FILE} ({tot_calls} calls, {tot_forms} matched, {len(agents_list)} agents).")


def main():
    parser = argparse.ArgumentParser(description="CRM x C-Zentrix Phone+Time Correlation Engine")
    parser.add_argument("--start", default=None)
    parser.add_argument("--end", default=None)
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args()
    correlator = CrmCzentrixCorrelator(start_date=args.start, end_date=args.end, force=args.force)
    correlator.correlate()


if __name__ == "__main__":
    main()
