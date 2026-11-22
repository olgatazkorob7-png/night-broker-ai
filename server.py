#!/usr/bin/env python3
"""Night Broker demo MVP: a dependency-free API and static web server."""
from __future__ import annotations

import json
import os
import re
import threading
import uuid
from datetime import datetime, timedelta, timezone
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse

ROOT = Path(__file__).resolve().parent
DATA_DIR = ROOT / "data"
DATA_FILE = DATA_DIR / "leads.json"
DATA_LOCK = threading.Lock()

CHANNELS = {
    "avito": "Авито",
    "cian": "Циан",
    "site": "Сайт",
    "telegram": "Telegram",
}
SPAM_RE = re.compile(
    r"(?:казино|ставки на спорт|заработ(?:ай|ок) без вложений|крипто-сигнал|\bairdrop\b|купить подписчиков|розыгрыш призов)",
    re.IGNORECASE,
)
URL_RE = re.compile(r"https?://|www\.", re.IGNORECASE)


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def iso(dt: datetime) -> str:
    return dt.isoformat(timespec="seconds")


def make_message(role: str, text: str, minutes_ago: int = 0) -> dict:
    return {
        "role": role,
        "text": text,
        "created_at": iso(utc_now() - timedelta(minutes=minutes_ago)),
    }


def seed_leads() -> list[dict]:
    now = utc_now()
    samples = [
        {
            "id": "nb-1048", "name": "Мария Егорова", "channel": "Авито", "status": "ready", "score": 92,
            "phone": "+7 999 214-56-78", "property_type": "2-комнатная квартира", "budget": 18000000,
            "mortgage": "Семейная", "districts": ["Хамовники", "Таганский"], "goal": "Для семьи", "city": "Москва",
            "age": 8, "last_message": "Ищем двушку для семьи, бюджет до 18 млн. Рассматриваем семейную ипотеку.",
            "conversation": [
                make_message("client", "Здравствуйте! Ищем двушку для семьи, бюджет до 18 млн.", 10),
                make_message("assistant", "Добрый вечер, Мария! Подскажите, рассматриваете семейную ипотеку и какие районы Москвы вам подходят?", 9),
                make_message("client", "Да, семейную ипотеку. В идеале Хамовники или Таганский. Можно позвонить: +7 999 214-56-78.", 8),
            ],
        },
        {
            "id": "nb-1047", "name": "Тимур Федоров", "channel": "Циан", "status": "new", "score": 56,
            "phone": "+7 903 550-14-31", "property_type": "Квартира", "budget": 12500000,
            "mortgage": None, "districts": ["Сокольники"], "goal": "Покупка", "city": "Москва",
            "age": 29, "last_message": "В Сокольниках есть варианты до 12–13 миллионов?",
            "conversation": [
                make_message("client", "В Сокольниках есть варианты до 12–13 миллионов?", 31),
                make_message("assistant", "Посмотрю подходящие варианты. Подскажите, пожалуйста, планируете ипотеку или покупку без неё?", 29),
            ],
        },
        {
            "id": "nb-1046", "name": "Алина Соколова", "channel": "Сайт", "status": "ready", "score": 84,
            "phone": "+7 916 740-22-03", "property_type": "Студия в новостройке", "budget": 9500000,
            "mortgage": "Да", "districts": ["СЗАО"], "goal": "Первая квартира", "city": "Москва",
            "age": 67, "last_message": "Студия в новостройке, до 9,5 млн, СЗАО. Ипотеку рассматриваю.",
            "conversation": [
                make_message("client", "Здравствуйте, интересует студия в новостройке. Бюджет до 9,5 млн, СЗАО.", 70),
                make_message("assistant", "Алина, добрый вечер! Ипотеку рассматриваете? Могу передать ваш запрос специалисту по новостройкам.", 69),
                make_message("client", "Да, рассматриваю. Это будет первая квартира.", 67),
            ],
        },
        {
            "id": "nb-1045", "name": "Павел Климов", "channel": "Telegram", "status": "spam", "score": 2,
            "phone": "", "property_type": "—", "budget": None, "mortgage": None, "districts": [],
            "goal": "—", "city": "Москва", "age": 86,
            "last_message": "Заработок без вложений — переходите по ссылке и забирайте бонус!",
            "conversation": [make_message("client", "Заработок без вложений — переходите по ссылке и забирайте бонус!", 86)],
        },
        {
            "id": "nb-1044", "name": "Дарья Белова", "channel": "Авито", "status": "new", "score": 42,
            "phone": "+7 926 112-80-48", "property_type": "Дом", "budget": None,
            "mortgage": "Нет", "districts": ["Химки"], "goal": "Покупка для родителей", "city": "Москва",
            "age": 131, "last_message": "Ищем небольшой дом рядом с Химками для родителей.",
            "conversation": [
                make_message("client", "Ищем небольшой дом рядом с Химками для родителей.", 133),
                make_message("assistant", "Понял. На какой бюджет ориентируетесь? И подойдёт ли звонок завтра утром?", 131),
            ],
        },
        {
            "id": "nb-1043", "name": "Сергей Власов", "channel": "Циан", "status": "ready", "score": 88,
            "phone": "+7 985 300-11-42", "property_type": "3-комнатная квартира", "budget": 24500000,
            "mortgage": "Без ипотеки", "districts": ["Пресня", "Арбат"], "goal": "Переезд", "city": "Москва",
            "age": 188, "last_message": "Трёшка до 24,5 млн, Пресня или Арбат. Без ипотеки.",
            "conversation": [
                make_message("client", "Трёшка до 24,5 млн, Пресня или Арбат. Без ипотеки.", 193),
                make_message("assistant", "Спасибо, Сергей. Уточню доступные варианты и передам запрос дежурному специалисту.", 188),
            ],
        },
    ]
    leads = []
    for sample in samples:
        item = dict(sample)
        age = item.pop("age")
        item["created_at"] = iso(now - timedelta(minutes=age))
        item["handoff"] = item["status"] == "ready"
        item["sent_to_crm"] = False
        leads.append(item)
    return leads


def load_leads() -> list[dict]:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if not DATA_FILE.exists():
        save_leads(seed_leads())
    try:
        with DATA_FILE.open("r", encoding="utf-8") as file:
            data = json.load(file)
        return data if isinstance(data, list) else seed_leads()
    except (OSError, json.JSONDecodeError):
        data = seed_leads()
        save_leads(data)
        return data


def save_leads(leads: list[dict]) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    temp = DATA_FILE.with_suffix(".tmp")
    with temp.open("w", encoding="utf-8") as file:
        json.dump(leads, file, ensure_ascii=False, indent=2)
    temp.replace(DATA_FILE)


def parse_budget(text: str) -> int | None:
    million = re.search(r"(?:до\s*)?(\d{1,2}(?:[.,]\d{1,2})?)\s*(?:млн\.?|миллион(?:а|ов)?)", text, re.IGNORECASE)
    if million:
        try:
            return int(float(million.group(1).replace(",", ".")) * 1_000_000)
        except ValueError:
            pass
    plain = re.search(r"(?:до\s*)?(\d[\d\s]{5,}\d)\s*(?:₽|руб(?:лей|ля)?\.?)?", text, re.IGNORECASE)
    if plain:
        digits = re.sub(r"\D", "", plain.group(1))
        if 6 <= len(digits) <= 9:
            return int(digits)
    return None


def extract_phone(text: str) -> str:
    match = re.search(r"(?:\+7|8)[\s(.-]*(?:\d[\s).(-]*){9,10}", text)
    return re.sub(r"\s+", " ", match.group(0)).strip() if match else ""


def qualify(name: str, channel: str, text: str, phone: str) -> dict:
    lowered = text.lower()
    spam_hits = len(SPAM_RE.findall(text)) + (1 if URL_RE.search(text) else 0)
    spam = spam_hits >= 1 and len(text) < 600

    budget = parse_budget(text)
    property_type = "—"
    for pattern, label in [
        (r"\bстуди\w*\b", "Студия"),
        (r"\b(?:однуш|1-комнат|однокомнат)\w*\b", "1-комнатная квартира"),
        (r"\b(?:двуш|2-комнат|двухкомнат)\w*\b", "2-комнатная квартира"),
        (r"\b(?:тр[её]ш|3-комнат|тр[еёх]комнат)\w*\b", "3-комнатная квартира"),
        (r"\bдом\w*\b", "Дом"),
        (r"\bучаст\w*\b", "Участок"),
        (r"\bквартир\w*\b", "Квартира"),
    ]:
        if re.search(pattern, lowered):
            property_type = label
            break

    district_patterns = [
        ("Хамовники", r"хамовник"), ("Таганский", r"таганск"), ("Пресня", r"пресн"),
        ("Арбат", r"арбат"), ("Сокольники", r"сокольник"), ("Химки", r"химк"),
        ("Мытищи", r"мытищ"), ("СЗАО", r"сзао"), ("САО", r"(?<![а-я])сао(?![а-я])"),
        ("ЮЗАО", r"юзао"), ("ЮАО", r"(?<![а-я])юао(?![а-я])"), ("ЗАО", r"(?<![а-я])зао(?![а-я])"),
        ("ВАО", r"(?<![а-я])вао(?![а-я])"), ("СВАО", r"свао"), ("ЮВАО", r"ювао"), ("ЦАО", r"цао"),
    ]
    districts = [district for district, pattern in district_patterns if re.search(pattern, lowered)]
    if not phone:
        phone = extract_phone(text)
    if re.search(r"без\s+ипотек|ипотек\w*.{0,14}не\s+рассматриваю", lowered):
        mortgage = "Без ипотеки"
    elif re.search(r"ипотек", lowered):
        mortgage = "Рассматривает"
    else:
        mortgage = None

    goal = "Покупка" if re.search(r"куп\w*|ищу|ищем|подбор", lowered) else "Уточняется"
    score = 0
    score += 25 if budget else 0
    score += 15 if mortgage is not None else 0
    score += 20 if districts else 0
    score += 20 if phone else 0
    score += 10 if property_type != "—" else 0
    score += 10 if goal == "Покупка" else 0
    status = "spam" if spam else ("ready" if score >= 70 else "new")

    missing = []
    if property_type == "—":
        missing.append("что именно подбираете — квартиру, студию или дом")
    if budget is None:
        missing.append("на какой бюджет ориентируетесь")
    if not districts:
        missing.append("какие районы вам подходят")
    if mortgage is None:
        missing.append("планируете ли ипотеку")
    if not phone:
        missing.append("номер телефона для связи")
    if missing:
        reply = f"Спасибо, {name.split()[0]}! Чтобы подобрать точные варианты, подскажите, пожалуйста, {missing[0]}."
    else:
        reply = "Спасибо, я собрал параметры и передал запрос дежурному специалисту. Он свяжется с вами в ближайшее рабочее время."
    if spam:
        reply = "Спасибо за сообщение. Передам его на проверку."

    return {
        "phone": phone,
        "property_type": property_type,
        "budget": budget,
        "mortgage": mortgage,
        "districts": districts,
        "goal": goal,
        "score": 2 if spam else score,
        "status": status,
        "assistant_reply": reply,
    }


class NightBrokerHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, fmt: str, *args) -> None:
        # Keep the dev preview logs concise.
        print(f"[{self.log_date_time_string()}] {fmt % args}")

    def send_json(self, data, status: int = 200) -> None:
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def read_json(self) -> dict:
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = 0
        if length > 1_000_000:
            raise ValueError("Запрос слишком большой")
        raw = self.rfile.read(length) if length else b"{}"
        try:
            value = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise ValueError("Некорректный JSON") from exc
        if not isinstance(value, dict):
            raise ValueError("Ожидался JSON-объект")
        return value

    def do_GET(self) -> None:
        path = urlparse(self.path).path
        if path == "/api/health":
            self.send_json({"status": "ok", "service": "night-broker", "mode": "demo"})
            return
        if path == "/api/leads":
            with DATA_LOCK:
                leads = load_leads()
            leads.sort(key=lambda lead: lead.get("created_at", ""), reverse=True)
            self.send_json({"leads": leads})
            return
        if path == "/api/stats":
            with DATA_LOCK:
                leads = load_leads()
            ready = sum(1 for lead in leads if lead.get("status") == "ready")
            spam = sum(1 for lead in leads if lead.get("status") == "spam")
            self.send_json({"total": len(leads), "ready": ready, "spam": spam, "avg_response_seconds": 46})
            return
        super().do_GET()

    def do_POST(self) -> None:
        path = unquote(urlparse(self.path).path)
        try:
            data = self.read_json()
        except ValueError as exc:
            self.send_json({"error": str(exc)}, 400)
            return

        if path == "/api/inbound":
            name = str(data.get("name") or "Новый клиент").strip()[:80]
            channel_key = str(data.get("channel") or "site").lower()
            channel = CHANNELS.get(channel_key, CHANNELS.get(channel_key.replace("ё", "е"), "Сайт"))
            text = str(data.get("text") or "").strip()[:3000]
            if not text:
                self.send_json({"error": "Добавьте текст обращения"}, 400)
                return
            phone = str(data.get("phone") or "").strip()[:40]
            fields = qualify(name, channel, text, phone)
            now = iso(utc_now())
            lead = {
                "id": f"nb-{uuid.uuid4().hex[:6]}",
                "name": name,
                "channel": channel,
                "status": fields["status"],
                "score": fields["score"],
                "phone": fields["phone"],
                "property_type": fields["property_type"],
                "budget": fields["budget"],
                "mortgage": fields["mortgage"],
                "districts": fields["districts"],
                "goal": fields["goal"],
                "city": "Москва",
                "created_at": now,
                "last_message": text,
                "conversation": [
                    {"role": "client", "text": text, "created_at": now},
                    {"role": "assistant", "text": fields["assistant_reply"], "created_at": iso(utc_now())},
                ],
                "handoff": fields["status"] == "ready",
                "sent_to_crm": False,
            }
            with DATA_LOCK:
                leads = load_leads()
                leads.insert(0, lead)
                save_leads(leads)
            self.send_json({"lead": lead}, 201)
            return

        if path == "/api/reset":
            with DATA_LOCK:
                leads = seed_leads()
                save_leads(leads)
            self.send_json({"leads": leads, "message": "Демо-данные восстановлены"})
            return

        message_match = re.fullmatch(r"/api/leads/([^/]+)/messages", path)
        if message_match:
            lead_id = message_match.group(1)
            text = str(data.get("text") or "").strip()[:1000]
            if not text:
                self.send_json({"error": "Введите текст ответа"}, 400)
                return
            with DATA_LOCK:
                leads = load_leads()
                lead = next((item for item in leads if item.get("id") == lead_id), None)
                if not lead:
                    self.send_json({"error": "Лид не найден"}, 404)
                    return
                message = {"role": "operator", "text": text, "created_at": iso(utc_now())}
                lead.setdefault("conversation", []).append(message)
                lead["last_message"] = text
                lead["handoff"] = True
                save_leads(leads)
            self.send_json({"lead": lead, "demo_only": True}, 201)
            return

        self.send_json({"error": "Маршрут не найден"}, 404)

    def do_PATCH(self) -> None:
        path = unquote(urlparse(self.path).path)
        match = re.fullmatch(r"/api/leads/([^/]+)", path)
        if not match:
            self.send_json({"error": "Маршрут не найден"}, 404)
            return
        try:
            data = self.read_json()
        except ValueError as exc:
            self.send_json({"error": str(exc)}, 400)
            return
        lead_id = match.group(1)
        with DATA_LOCK:
            leads = load_leads()
            lead = next((item for item in leads if item.get("id") == lead_id), None)
            if not lead:
                self.send_json({"error": "Лид не найден"}, 404)
                return
            if "status" in data:
                if data["status"] not in {"new", "ready", "spam"}:
                    self.send_json({"error": "Недопустимый статус"}, 400)
                    return
                lead["status"] = data["status"]
            if "handoff" in data:
                lead["handoff"] = bool(data["handoff"])
            if "sent_to_crm" in data:
                # This flag is only a prototype marker; no CRM call is made.
                lead["sent_to_crm"] = bool(data["sent_to_crm"])
            lead["updated_at"] = iso(utc_now())
            save_leads(leads)
        self.send_json({"lead": lead, "demo_only": True})


def main() -> None:
    port = int(os.environ.get("PORT", "8000"))
    server = ThreadingHTTPServer(("0.0.0.0", port), NightBrokerHandler)
    print(f"Ночной брокер · демо-сервер запущен: http://0.0.0.0:{port}")
    print("API: GET /api/health · GET /api/leads · POST /api/inbound")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
