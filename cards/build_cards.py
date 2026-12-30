"""[3a] Service cards, hand-extracted from the Dec 11, 2026 crawl (four state pages added Dec 30).

Every filled field carries the exact supporting quote and the source URL; the
verifier (engine/verify_cards.py) fails if a quote is not found verbatim in the
crawled text of that URL. A field set to GAP is something no crawled public
page states; it becomes a finding in the audit and a handoff in the bot.

When an Anthropic key is available, engine/extract_cards.py can draft these
same fields with Claude; this hand-built set is the gold standard it is scored
against.
"""
import json
from pathlib import Path

O = "https://orange.floridahealth.gov"
BIRTH = f"{O}/certificates/birth-certificates/"
DEATH = f"{O}/certificates/death-certificates/"
BIRTH_APP = f"{O}/wp-content/uploads/sites/50/2025/03/APPL-FOR-BIRTH-CERT-2022-updated.pdf"
DEATH_APP = f"{O}/wp-content/uploads/sites/50/2025/03/FILLABLE-DH-1961-June-2013-12-24.pdf"
STATE = "https://www.floridahealth.gov"
STATE_BIRTH = f"{STATE}/certificates-records/birth-certificates/"
STATE_DEATH = f"{STATE}/certificates-records/death-certificates/"
STATE_POOLS = f"{STATE}/community-environmental-public-health/environmental-public-health/water-quality/public-swimming-pools/"
STATE_TATTOO = f"{STATE}/licensing-regulations/regulated-professions/tattooing/"
CERTS = f"{O}/certificates/"
VITAL_LOC = f"{O}/location/vital-statistics-central-health-center-building-2/"
IMM = f"{O}/programs-and-services/clinical-and-nutrition-services/immunizations/"
IMM_ADULT = f"{O}/programs-and-services/clinical-and-nutrition-services/immunizations/adult-immunization/"
TRAVEL = f"{O}/programs-and-services/clinical-and-nutrition-services/immunizations/travel-vaccine-information/"
SCHOOL_REQ = f"{O}/programs-and-services/clinical-and-nutrition-services/school-health/school-enrollment-requirements/"
SCHOOL = f"{O}/programs-and-services/clinical-and-nutrition-services/school-health/"
CENTRAL = f"{O}/location/central-health-center-building-1/"
EPH = f"{O}/programs-and-services/environmental-public-health/"
SEPTIC = f"{O}/programs-and-services/environmental-public-health/onsite-sewage-disposal/"
SEPTIC_REQ = f"{O}/programs-and-services/environmental-public-health/onsite-sewage-disposal/septic-inspection-request/"
EPH_LOC = f"{O}/location/environmental-public-health/"
WATER = f"{O}/programs-and-services/environmental-public-health/drinking-water/"
POOLS = f"{O}/programs-and-services/environmental-public-health/pools-and-spas/"
STD = f"{O}/programs-and-services/infectious-disease-services/stds/"
DENTAL = f"{O}/programs-and-services/clinical-and-nutrition-services/dental-health/"
ELIG = f"{O}/programs-and-services/clinical-and-nutrition-services/eligibility-requirements/"
HOFFNER = f"{O}/location/hoffner-health-center/"
FP = f"{O}/programs-and-services/clinical-and-nutrition-services/family-planning-and-prenatal-health/"
SOUTH = f"{O}/location/south-side-health-center/"
HIM = f"{O}/programs-and-services/clinical-and-nutrition-services/health-information-management-medical-records/him-fee-schedule-and-faqs/"
HOME = f"{O}/"

GAP = None
VERIFIED = "2026-12-11"


def F(value, quote, source, value_es=None, note=None, note_es=None):
    d = {"value": value, "value_es": value_es, "quote": quote, "source": source}
    if note:
        d["note"] = note
        d["note_es"] = note_es
    return d


FIELDS = ["eligibility", "documents", "fee", "location", "hours", "phone", "appointment", "processing_time", "how_to", "languages"]

cards = [
  {
    "id": "birth_certificate", "area": "vital_records",
    "name": "Birth certificates", "name_es": "Actas de nacimiento",
    "keywords": ["birth certificate", "birth certificates", "birth record", "vital records", "vital statistics", "certified copy",
                 "acta de nacimiento", "certificado de nacimiento", "partida de nacimiento", "nacimiento", "before 1930", "vitalchek"],
    "fields": {
      "fee": F("$15 for a birth certificate; $8 for each additional certificate (ordered in person or by mail).",
               "$15 Birth Certificates", BIRTH,
               "$15 por acta de nacimiento; $8 por cada copia adicional (en persona o por correo).",
               note="VitalChek (online) fees may differ from the office fees.",
               note_es="Las tarifas de VitalChek (en línea) pueden ser diferentes a las de la oficina."),
      "documents": F("A valid (not expired) photo ID such as a driver's license, state ID, passport or military ID, plus a completed Birth Certificate Application (English or Spanish). For mailed requests, include a clear photocopy of the ID.",
                     "A valid form of photo identification such as a driver’s license, state-issued ID, passport, or military ID.", BIRTH,
                     "Una identificación con foto vigente (licencia de conducir, ID estatal, pasaporte o ID militar) y la solicitud de acta de nacimiento completada (inglés o español). Si envía por correo, incluya una fotocopia clara de la identificación."),
      "location": F("Vital Statistics, Central Health Center Building 2: 807 West Church St., Orlando, FL 32805.",
                    "807 West Church St., Orlando, FL 32805", VITAL_LOC,
                    "Estadísticas Vitales, Central Health Center Edificio 2: 807 West Church St., Orlando, FL 32805."),
      "hours": F("Monday to Friday, 8 a.m. to 5 p.m. Closed Saturday and Sunday.",
                 "Monday | 8 a.m. – 5 p.m.", VITAL_LOC,
                 "Lunes a viernes, 8 a.m. a 5 p.m. Cerrado sábado y domingo."),
      "phone": F("407-858-1460 (Vital Statistics)", "407-858-1460", BIRTH, "407-858-1460 (Estadísticas Vitales)"),
      "appointment": F("Walk-in orders are accepted: the state says you can mail in or walk in to a county health department for Florida birth records from 1917 on. The county page doesn't mention appointments.",
                       "Mail-in or walk-in to a local county health department for Florida birth records from 1917 to present.", STATE_BIRTH,
                       "Se aceptan pedidos sin cita: el estado indica que puede ir en persona o enviar por correo su pedido a un departamento de salud del condado para actas de Florida desde 1917. La página del condado no menciona citas."),
      "processing_time": F("The Orange office doesn't publish its own time, so call 407-858-1460 to check. If you mail your order to the state office in Jacksonville instead, normal processing is 3–5 business days plus shipping. No time is given for VitalChek orders.",
                           "Normal processing time for computer-generated birth certificates is 3-5 business days, not including shipping time.", STATE_BIRTH,
                           "La oficina de Orange no publica cuánto tarda; llame al 407-858-1460 para confirmar. Si envía su pedido por correo a la oficina estatal en Jacksonville, el trámite normal es de 3 a 5 días hábiles más el envío. No se indica cuánto tardan los pedidos por VitalChek."),
      "eligibility": F("Only the person on the record (18 or older), a parent listed on it, a legal guardian (with guardianship papers), their legal representative, or someone with a court order. Anyone else, like a sibling, grandparent or friend, needs a notarized Affidavit to Release a Birth Certificate from one of those people, plus copies of both photo IDs.",
                       "Birth certificates can be issued only to:", BIRTH_APP,
                       "Solo la persona nombrada en el acta (18 años o más), un padre o madre que figure en ella, un tutor legal (con documentos de tutela), su representante legal, o alguien con orden judicial. Cualquier otra persona, como un hermano, abuelo o amigo, necesita una declaración jurada notarizada (Affidavit to Release a Birth Certificate) de una de esas personas y copias de ambas identificaciones con foto."),
      "mailing_address": F("Vital Statistics Department, 807 West Church Street, Bldg. #2, Orlando, FL 32805. Include the completed application, a copy of your photo ID, payment and a self-addressed stamped envelope.",
                           "Vital Statistics Department 807 West Church Street, Bldg. #2 Orlando, FL 32805", BIRTH_APP,
                           "Vital Statistics Department, 807 West Church Street, Bldg. #2, Orlando, FL 32805. Incluya la solicitud completada, una copia de su identificación con foto, el pago y un sobre con su dirección y estampilla."),
      "payment": F("For mailed orders: American Express, Visa, Discover, Mastercard or money order. No personal checks. The pages don't list payment types for in-person orders.",
                   "AMERICAN EXPRESS, VISA, DISCOVER, MASTERCARD OR MONEY ORDER ONLY", BIRTH_APP,
                   "Para pedidos por correo: American Express, Visa, Discover, Mastercard o giro postal (money order). No se aceptan cheques personales. Las páginas no indican las formas de pago en persona."),
      "how_to": F("Three ways: in person at the Vital Statistics office, by mail to that office, or online through VitalChek (the only vendor authorized by the Florida Department of Health). Births before 1930, and records under seal, must be requested from the state Bureau of Vital Statistics in Jacksonville.",
                  "Orders may be placed online, by mail, or in-person.", BIRTH,
                  "Tres formas: en persona en la oficina de Estadísticas Vitales, por correo a esa oficina, o en línea por VitalChek (el único proveedor autorizado). Los nacimientos antes de 1930 y los registros sellados se piden a la Oficina Estatal de Estadísticas Vitales en Jacksonville."),
      "languages": F("Application available in English and Spanish.", "Birth Certificate Application Form ( English or Spanish )", BIRTH,
                     "Solicitud disponible en inglés y español."),
    },
    "buried": {
      "processing_time": "The county page gives no processing time. Only the state office's time (3-5 business days) is published, on the state site.",
      "eligibility": "The birth certificate page never says who may order. The rule is only on page 2 of the application PDF.",
      "appointment": "The county page doesn't say whether Vital Statistics takes walk-ins. Only the state site says county offices do.",
      "mailing_address": "The page says you can mail your request but gives no mailing address. It is only on page 2 of the application PDF.",
    },
    "handoff": {"office": "Vital Statistics (birth and death certificates)", "office_es": "Estadísticas Vitales (actas de nacimiento y defunción)",
                "phone": "407-858-1460", "hours": "Mon–Fri 8 a.m.–5 p.m.", "hours_es": "Lun–Vie 8 a.m.–5 p.m.",
                "address": "807 West Church St., Orlando, FL 32805", "bring": "Valid photo ID and the completed application",
                "bring_es": "Identificación con foto vigente y la solicitud completada", "url": BIRTH},
  },
  {
    "id": "death_certificate", "area": "vital_records",
    "name": "Death certificates", "name_es": "Certificados de defunción",
    "keywords": ["death certificate", "death certificates", "death record", "cause of death", "certificado de defuncion", "acta de defuncion", "defuncion"],
    "fields": {
      "fee": F("$10 per death certificate.", "$10 Death Certificate", DEATH, "$10 por certificado de defunción."),
      "documents": F("A clear copy of a valid driver's license, passport, state ID or military ID. Also a filled-out Death Certificate Application (English or Spanish) and the fee.",
                     "A legible copy of a valid driver’s license, passport, state-issued ID, or military identification card must accompany all requests.", DEATH,
                     "Copia legible de licencia de conducir, pasaporte, ID estatal o militar vigente, la solicitud de certificado de defunción completada (inglés o español) y la tarifa."),
      "eligibility": F("The Orange office issues death certificates for Florida deaths from 2009 to present; earlier deaths go to the state Bureau of Vital Statistics in Jacksonville or VitalChek. To get the cause of death you must be a family member or legal representative.",
                       "You must be a family member or legal representative when requesting cause of death.", DEATH,
                       "La oficina de Orange emite certificados para muertes en Florida desde 2009; las anteriores se piden a la Oficina Estatal en Jacksonville o por VitalChek. Para obtener la causa de muerte debe ser familiar o representante legal."),
      "location": F("Vital Statistics, Central Health Center Building 2: 807 West Church St., Orlando, FL 32805.", "807 West Church St., Orlando, FL 32805", VITAL_LOC,
                    "Estadísticas Vitales: 807 West Church St., Orlando, FL 32805."),
      "hours": F("Monday to Friday, 8 a.m. to 5 p.m. Closed weekends.", "Monday | 8 a.m. – 5 p.m.", VITAL_LOC, "Lunes a viernes, 8 a.m. a 5 p.m. Cerrado fines de semana."),
      "phone": F("407-858-1460 (Vital Statistics)", "407-858-1460", DEATH, "407-858-1460 (Estadísticas Vitales)"),
      "how_to": F("In person or by mail at the Vital Statistics office, or online through VitalChek. Deaths before 2009 must be requested from the state Bureau of Vital Statistics in Jacksonville or through VitalChek.",
                  "Any death prior to 2009 must be requested from the Florida Department of Health’s Bureau of Vital Statistics in Jacksonville or through VitalChek® .", DEATH,
                  "En persona o por correo en la oficina de Estadísticas Vitales, o en línea por VitalChek. Las muertes antes de 2009 se piden a la Oficina Estatal en Jacksonville o por VitalChek."),
      "appointment": F("Walk-in orders are accepted: the state says you can mail in or walk in to a county health department for deaths from 2009 on. The county page doesn't mention appointments.",
                       "Mail-in or Walk-in to a local county health department in Florida for deaths occurring from 2009 to present only.", STATE_DEATH,
                       "Se aceptan pedidos sin cita: el estado indica que puede ir en persona o enviar por correo su pedido a un departamento de salud del condado para muertes desde 2009. La página del condado no menciona citas."),
      "processing_time": F("The Orange office doesn't publish its own time, so call 407-858-1460 to check. If you mail your order to the state office in Jacksonville instead, normal processing is 3–5 business days plus shipping for deaths from 2009 on, and longer for older records.",
                           "Normal processing time for death certificates from 2009 to present is 3-5 business days not including shipping time.", STATE_DEATH,
                           "La oficina de Orange no publica cuánto tarda; llame al 407-858-1460 para confirmar. Si envía su pedido por correo a la oficina estatal en Jacksonville, el trámite normal es de 3 a 5 días hábiles más el envío para muertes desde 2009, y más para registros anteriores."),
      "mailing_address": F("Vital Statistics Department, 807 West Church Street, Bldg. #2, Orlando, FL 32805. Include the completed application, a copy of your photo ID, payment and a self-addressed stamped envelope.",
                           "Vital Statistics Department 807 West Church Street, Bldg. #2 Orlando, FL 32805", DEATH_APP,
                           "Vital Statistics Department, 807 West Church Street, Bldg. #2, Orlando, FL 32805. Incluya la solicitud completada, una copia de su identificación con foto, el pago y un sobre con su dirección y estampilla."),
      "languages": F("Application available in English and Spanish.", "Death Certificate Application ( English or Spanish )", DEATH, "Solicitud disponible en inglés y español."),
    },
    "buried": {"processing_time": "The county page gives no processing time. Only the state office's time (3-5 business days) is published, on the state site.",
               "appointment": "The county page doesn't say whether Vital Statistics takes walk-ins. Only the state site says county offices do.",
               "mailing_address": "The page offers mail ordering but gives no mailing address. It is only on page 2 of the application PDF."},
    "handoff": {"office": "Vital Statistics", "office_es": "Estadísticas Vitales", "phone": "407-858-1460", "hours": "Mon–Fri 8 a.m.–5 p.m.",
                "hours_es": "Lun–Vie 8 a.m.–5 p.m.", "address": "807 West Church St., Orlando, FL 32805", "url": DEATH},
  },
  {
    "id": "immunizations", "area": "immunizations",
    "name": "Immunization Clinic (shots for children and adults)", "name_es": "Clínica de vacunas (niños y adultos)",
    "keywords": ["immunization clinic", "flu shot", "hpv", "tetanus", "hepatitis", "shingles", "mmr", "clinica de vacunas", "book a vaccine", "vaccine appointment"],
    "weak_keywords": ["immunization", "immunizations", "vaccine", "vaccines", "vaccination", "shot", "shots", "vacuna", "vacunas", "vacunacion", "inyeccion"],
    "fields": {
      "documents": F("Your picture ID and all previous immunization records for each person getting shots. Prior records must be available before or at the visit.",
                     "Please bring your picture ID and all previous immunization records for each individual needing services to your appointment", IMM,
                     "Su identificación con foto y todos los registros de vacunas anteriores de cada persona que se vacunará. Los registros deben estar disponibles antes o durante la visita."),
      "hours": F("Monday to Friday, 8 a.m. to 4 p.m. (per the Immunizations page).", "The Immunization Clinic is open Monday – Friday from 8 a.m. – 4 p.m.", IMM,
                 "Lunes a viernes, 8 a.m. a 4 p.m. (según la página de Vacunas).",
                 note="The Central Health Center location page lists Immunizations as 8 a.m. to 5 p.m.; confirm closing time by phone.",
                 note_es="La página de ubicación del Central Health Center indica 8 a.m. a 5 p.m.; confirme la hora de cierre por teléfono."),
      "location": F("Central Health Center, 832 West Central Blvd., Orlando, FL 32805.", "832 West Central Blvd., Orlando, FL 32805", CENTRAL,
                    "Central Health Center, 832 West Central Blvd., Orlando, FL 32805."),
      "appointment": F("By appointment: call 407-723-5004 or book online.", "To schedule your appointment, call 407-723-5004 or book online .", IMM,
                       "Con cita: llame al 407-723-5004 o reserve en línea."),
      "phone": F("407-723-5004 (Immunizations)", "407-723-5004", IMM, "407-723-5004 (Vacunas)"),
      "how_to": F("Call 407-723-5004 or book online, then bring photo ID and prior shot records to the appointment.", "To schedule your appointment, call 407-723-5004 or book online .", IMM,
                  "Llame al 407-723-5004 o reserve en línea, y lleve identificación con foto y registros de vacunas anteriores a la cita."),
      "fee": GAP,
      "eligibility": F("Children and adults. Adult vaccines are available for a fee; Medicaid is accepted for eligible people 19–20, and Medicare for flu and pneumonia. Some adult vaccines need a written prescription.",
                       "The following adult immunizations are available for a fee.", IMM_ADULT,
                       "Niños y adultos. Las vacunas para adultos tienen costo; se acepta Medicaid para personas elegibles de 19–20 años y Medicare para gripe y neumonía. Algunas requieren receta escrita."),
      "processing_time": GAP, "languages": GAP,
    },
    "gap_reasons": {"fee": "The Immunizations page lists no prices, no Vaccines for Children (VFC) information and no insurance guidance for children.",
                    "languages": "No language-assistance information on the Immunizations page.",
                    },
    "handoff": {"office": "Immunization Clinic", "office_es": "Clínica de vacunas", "phone": "407-723-5004", "hours": "Mon–Fri 8 a.m.–4 p.m.",
                "hours_es": "Lun–Vie 8 a.m.–4 p.m.", "address": "832 West Central Blvd., Orlando, FL 32805",
                "bring": "Photo ID and all previous shot records", "bring_es": "Identificación con foto y todos los registros de vacunas", "url": IMM},
  },
  {
    "id": "school_immunization_form", "area": "immunizations",
    "name": "School shot form (DH 680) and exemptions", "name_es": "Formulario escolar de vacunas (DH 680) y exenciones",
    "keywords": ["school", "colegio", "papel azul", "blue form", "blue card", "blue paper", "tarjeta azul", "daycare", "day care", "guarderia", "dh 680", "dh680", "680", "school shot", "school shots", "school form", "school immunization", "school enrollment", "enroll", "kindergarten",
                 "school entry", "back to school", "exemption", "religious exemption", "dh 681", "681", "school-age", "school age", "school physical",
                 "formulario escolar", "escuela", "exencion", "matricula"],
    "fields": {
      "how_to": F("Florida schools require Form DH 680 (Florida Certification of Immunization). It is not available to the public: a licensed Florida physician, APRN or the county health department completes it, usually printed from Florida SHOTS. Bring your child's complete immunization history. DOH-Orange provides the 680 (and religious exemption) only through the Immunization Clinic (407-723-5004).",
                  "The Florida Certification of Immunization, Form DH 680, must be used to document the immunizations required for enrollment and attendance in Florida schools.", SCHOOL_REQ,
                  "Las escuelas de Florida exigen el Formulario DH 680 (Certificación de Vacunación de Florida). No está disponible al público: lo completa un médico o APRN con licencia en Florida o el departamento de salud del condado, normalmente impreso desde Florida SHOTS. Lleve el historial completo de vacunas de su hijo. DOH-Orange entrega el 680 (y la exención religiosa) solo en la Clínica de Vacunas (407-723-5004)."),
      "documents": F("Your child's complete immunization history (records from other states or countries count), and ID.",
                     "It is recommended that parents obtain a copy of the child’s complete immunization history before leaving the current state of residence.", SCHOOL_REQ,
                     "El historial completo de vacunas de su hijo (se aceptan registros de otros estados o países) e identificación."),
      "eligibility": F("Required for school entry, attendance or transfer. Religious exemption is Form DH 681 from a county health department; temporary or permanent medical exemptions are documented on the DH 680 by a private health care provider.",
                       "Form DH 681, Religious Exemption From Immunization, is issued if immunizations are in conflict with the religious tenets and practices of the child’s parent or guardian.", SCHOOL_REQ,
                       "Se requiere para entrar, asistir o transferirse a una escuela. La exención religiosa es el Formulario DH 681 del departamento de salud; las exenciones médicas las documenta un proveedor privado en el DH 680."),
      "fee": F("Free school-age immunization events (up to age 18) are held at the Global Family Welcome Center; appointments required (407-858-1438). The clinic's own fee for a 680 is not published.",
               "No Cost", SCHOOL, "Hay eventos de vacunación gratis para niños en edad escolar (hasta 18 años) en el Global Family Welcome Center; se requiere cita (407-858-1438). El costo del 680 en la clínica no está publicado."),
      "phone": F("407-723-5004 (Immunization Clinic)", "The immunization form needed for school admittance (680) or religious exemption will only be provided through the immunization clinic", HIM,
                 "407-723-5004 (Clínica de vacunas)"),
      "hours": F("Immunization Clinic: Monday to Friday, 8 a.m. to 4 p.m.", "The Immunization Clinic is open Monday – Friday from 8 a.m. – 4 p.m.", IMM, "Clínica de vacunas: lunes a viernes, 8 a.m. a 4 p.m."),
      "location": F("Central Health Center, 832 West Central Blvd., Orlando, FL 32805.", "832 West Central Blvd., Orlando, FL 32805", CENTRAL),
      "appointment": F("Appointments are required for the free school-age events; the clinic books at 407-723-5004.", "Appointments are required", SCHOOL,
                       "Se requiere cita para los eventos gratis; la clínica agenda al 407-723-5004."),
      "processing_time": GAP, "languages": GAP,
    },
    "gap_reasons": {"processing_time": "No page says whether a DH 680 is printed same-day at the clinic.",
                    "languages": "Not stated.",
                    "_page": "The main Immunizations page never mentions the DH 680; it appears only on the School Enrollment page and in a medical-records FAQ."},
    "handoff": {"office": "Immunization Clinic", "office_es": "Clínica de vacunas", "phone": "407-723-5004", "hours": "Mon–Fri 8 a.m.–4 p.m.",
                "hours_es": "Lun–Vie 8 a.m.–4 p.m.", "address": "832 West Central Blvd., Orlando, FL 32805",
                "bring": "Your child's full shot history and photo ID", "bring_es": "Historial completo de vacunas e identificación con foto", "url": SCHOOL_REQ},
  },
  {
    "id": "travel_vaccines", "area": "immunizations",
    "name": "Travel vaccines", "name_es": "Vacunas para viajes",
    "keywords": ["travel", "traveling", "trip abroad", "travel vaccine", "travel vaccines", "travel shots", "yellow fever", "typhoid", "international travel", "traveling abroad", "vacunas para viaje", "viaje"],
    "fields": {
      "eligibility": F("DOH-Orange's Immunization Program does not provide travel and international immunizations. Options listed: ORHS Health Services for Travelers (407-646-6821), DOH-Seminole (407-665-3281), Passport Health (407-841-9582).",
                       "The Immunization Program does not provide travel and international immunization.", TRAVEL,
                       "El programa de vacunas de DOH-Orange no ofrece vacunas para viajes internacionales. Opciones: ORHS Health Services for Travelers (407-646-6821), DOH-Seminole (407-665-3281), Passport Health (407-841-9582)."),
      "phone": F("ORHS Health Services for Travelers 407-646-6821; DOH-Seminole 407-665-3281; Passport Health 407-841-9582.", "407-646-6821", TRAVEL),
      "how_to": F("Contact one of the listed travel-vaccine providers; travel services are by appointment only.", "Travel Services are by appointment only.", TRAVEL,
                  "Comuníquese con uno de los proveedores indicados; los servicios de viaje son solo con cita."),
      "fee": GAP, "documents": GAP, "location": GAP, "hours": GAP, "appointment": GAP, "processing_time": GAP, "languages": GAP,
    },
    "notice": F("DOH-Orange's Immunization Program does not provide travel or international vaccines. The county page lists ORHS Health Services for Travelers (407-646-6821), DOH-Seminole (407-665-3281) and Passport Health (407-841-9582).",
                "The Immunization Program does not provide travel and international immunization.", TRAVEL,
                "El programa de vacunas de DOH-Orange no ofrece vacunas para viajes. La página del condado indica ORHS Health Services for Travelers (407-646-6821), DOH-Seminole (407-665-3281) y Passport Health (407-841-9582)."),
    "gap_reasons": {"_page": "The adult immunization page says some vaccines 'may be considered for international travel', while the travel page says travel immunization is not provided. Worth one clarifying line."},
    "handoff": {"office": "Immunization Clinic", "phone": "407-723-5004", "url": TRAVEL},
  },
  {
    "id": "septic", "area": "environmental_health",
    "name": "Septic systems (OSTDS permits and inspections)", "name_es": "Sistemas sépticos (permisos e inspecciones)",
    "weak_keywords": ["environmental health", "environmental public health", "salud ambiental"],
    "keywords": ["septic", "septic tank", "ostds", "onsite sewage", "drainfield", "drain field", "sewage", "septic inspection", "septic permit",
                 "myfloridaehpermit", "ehpermit", "invoice", "septico", "tanque septico", "fosa septica"],
    "fields": {
      "phone": F("407-858-1497 (Environmental Public Health)", "407-858-1497", SEPTIC, "407-858-1497 (Salud Pública Ambiental)"),
      "location": F("Environmental Public Health: 1001 Executive Center Drive, Suite 200, Orlando, FL 32803. Also served at the Ocoee Service Center, 475 Story Road, Suite 1, Ocoee.",
                    "1001 Executive Center Drive – Suite 200, Orlando, FL 32803", EPH_LOC,
                    "Salud Pública Ambiental: 1001 Executive Center Drive, Suite 200, Orlando, FL 32803. También en Ocoee Service Center, 475 Story Road, Suite 1, Ocoee."),
      "hours": F("Monday to Friday, 8 a.m. to 5 p.m. Closed weekends.", "Monday | 8 a.m. – 5 p.m.", EPH_LOC, "Lunes a viernes, 8 a.m. a 5 p.m."),
      "how_to": F("Contractors and homeowners request construction, final or private inspections with the online Septic Inspection Request form; requests submitted before 4:00 p.m. get a response the next business day. Bills can be paid in person, by mail, or at MyFloridaEHPermit.com. Private-provider inspection notices go to orangeevhprivateinspections@FLHealth.gov.",
                  "Any request forms submitted before 4:00pm will be responded to within the next business day.", SEPTIC_REQ,
                  "Contratistas y propietarios piden inspecciones con el formulario en línea; las solicitudes antes de las 4:00 p.m. reciben respuesta el siguiente día hábil. Las facturas se pagan en persona, por correo o en MyFloridaEHPermit.com."),
      "processing_time": F("Inspection requests submitted before 4:00 p.m. are responded to within the next business day. Permit review times are not published.",
                           "Any request forms submitted before 4:00pm will be responded to within the next business day.", SEPTIC_REQ,
                           "Las solicitudes de inspección antes de las 4:00 p.m. reciben respuesta el siguiente día hábil. No se publican tiempos de revisión de permisos."),
      "eligibility": F("Since July 1, 2021 the state DEP oversees septic rules, but the county health department still does septic permitting and inspections.",
                       "the county health department offices will continue to do the permitting and inspection for septic tanks", SEPTIC,
                       "Desde el 1 de julio de 2021 el DEP supervisa las normas, pero el departamento de salud del condado sigue haciendo los permisos e inspecciones."),
      "fee": GAP, "documents": GAP, "appointment": GAP, "languages": GAP,
    },
    "gap_reasons": {"fee": "No septic permit or inspection fees on the county page (forms and fees are pointed to DEP).",
                    "documents": "No list of what to submit with a permit application on the county page."},
    "handoff": {"office": "Environmental Public Health", "office_es": "Salud Pública Ambiental", "phone": "407-858-1497", "hours": "Mon–Fri 8 a.m.–5 p.m.",
                "hours_es": "Lun–Vie 8 a.m.–5 p.m.", "address": "1001 Executive Center Drive, Suite 200, Orlando, FL 32803", "url": SEPTIC},
  },
  {
    "id": "well_water", "area": "environmental_health",
    "name": "Wells and drinking water", "name_es": "Pozos y agua potable",
    "keywords": ["well", "wells", "well water", "drinking water", "water test", "water testing", "bacteria in water", "iron", "water system",
                 "limited use", "well construction", "pozo", "agua potable", "prueba de agua"],
    "fields": {
      "phone": F("407-858-1497. Best time to call is 8–10 a.m.", "Call 407-858-1497 to discuss any problems you may be having with your drinking water.", WATER,
                 "407-858-1497. El mejor horario para llamar es 8–10 a.m."),
      "fee": F("Private well tests when you bring a sample to the office: $49 for coliform bacteria, $44 for fecal coliform, $51 for lead, $62 for nitrate. Small shared or business water systems pay a $175 annual renewal fee, which includes a bacteria test.",
               "bring a sample to our office for a $49 coliform bacteria testing fee and $44 for a Fecal Coliform.", WATER,
               "Pruebas de pozos privados si lleva una muestra a la oficina: $49 bacterias coliformes, $44 coliformes fecales, $51 plomo, $62 nitrato. Los sistemas de agua compartidos o de negocios pagan una renovación anual de $175, que incluye una prueba de bacterias."),
      "processing_time": F("Lead and nitrate results take 2 weeks. The page doesn't give a time for bacteria results.", "The test results take 2 weeks to complete.", WATER,
                           "Los resultados de plomo y nitrato tardan 2 semanas. La página no indica cuánto tardan los de bacterias."),
      "eligibility": F("DOH-Orange oversees small shared and business water systems, and the building of private, monitoring and irrigation wells. Larger community water supplies are overseen by the state DEP.",
                       "We also regulate private, monitoring, and irrigation well construction.", WATER,
                       "DOH-Orange regula sistemas de agua de uso limitado y la construcción de pozos privados; los sistemas comunitarios grandes los regula el DEP."),
      "location": F("Environmental Public Health: 1001 Executive Center Drive, Suite 200, Orlando, FL 32803.", "1001 Executive Center Drive – Suite 200, Orlando, FL 32803", EPH_LOC),
      "hours": F("Monday to Friday, 8 a.m. to 5 p.m.", "Monday | 8 a.m. – 5 p.m.", EPH_LOC, "Lunes a viernes, 8 a.m. a 5 p.m."),
      "how_to": F("Call 407-858-1497 (best 8–10 a.m.) about water problems such as bacteria, odors or iron; the office offers testing for private wells.",
                  "We provide testing services for private wells for the following problems:", WATER,
                  "Llame al 407-858-1497 (mejor 8–10 a.m.) por problemas de agua; la oficina ofrece pruebas para pozos privados."),
      "documents": GAP, "appointment": GAP, "languages": GAP,
    },
    "buried": {"processing_time": "The page gives a turnaround for lead and nitrate tests (2 weeks) but not for bacteria tests."},
    "handoff": {"office": "Environmental Public Health (water)", "phone": "407-858-1497", "hours": "Mon–Fri 8 a.m.–5 p.m. (best 8–10 a.m.)", "url": WATER},
  },
  {
    "id": "pools", "area": "environmental_health",
    "name": "Public pools and spas", "name_es": "Piscinas y spas públicos",
    "keywords": ["pool", "pools", "spa", "spas", "swimming pool", "public pool", "bathing", "piscina", "piscinas"],
    "fields": {
      "how_to": F("Call Environmental Public Health at 407-858-1497 to report a health or safety problem at a public pool, get a copy or the status of a permit, renew it, or ask for a re-inspection. Pool inspection results can also be searched online on the state site.",
                  "Reporting health or safety violation", STATE_POOLS,
                  "Llame a Salud Pública Ambiental al 407-858-1497 para reportar un problema de salud o seguridad en una piscina pública, pedir copia o estado de un permiso, renovarlo o solicitar una reinspección. Los resultados de inspecciones también se pueden buscar en el sitio del estado."),
      "eligibility": F("The Florida Department of Health regulates all public pools and bathing places under Chapter 64E-9, Florida Administrative Code.",
                       "The Florida Department of Health regulates all public pools and bathing places as defined in Chapter 64E-9 of the Florida Administrative Code.", POOLS,
                       "El Departamento de Salud de Florida regula todas las piscinas públicas según el Capítulo 64E-9 del Código Administrativo de Florida."),
      "phone": F("407-858-1497 (Environmental Public Health)", "407-858-1497", EPH, "407-858-1497 (Salud Pública Ambiental)"),
      "location": F("Environmental Public Health: 1001 Executive Center Drive, Suite 200, Orlando, FL 32803.", "1001 Executive Center Drive – Suite 200, Orlando, FL 32803", EPH_LOC),
      "hours": F("Monday to Friday, 8 a.m. to 5 p.m.", "Monday | 8 a.m. – 5 p.m.", EPH_LOC, "Lunes a viernes, 8 a.m. a 5 p.m."),
      "fee": GAP, "documents": GAP, "appointment": GAP, "processing_time": GAP, "languages": GAP,
    },
    "buried": {"how_to": "The county Pools page has no permit steps or complaint process. Those are only on the state site."},
    "gap_reasons": {},
    "handoff": {"office": "Environmental Public Health", "phone": "407-858-1497", "hours": "Mon–Fri 8 a.m.–5 p.m.", "url": POOLS},
  },
  {
    "id": "std_clinic", "area": "clinic_services",
    "name": "STD/STI testing clinic", "name_es": "Clínica de pruebas de ETS/ITS",
    "keywords": ["std", "stds", "sti", "stis", "std testing", "std test", "sti testing", "hiv test", "hiv testing", "chlamydia", "gonorrhea", "syphilis",
                 "sexually transmitted", "ets", "prueba de vih", "clinica de ets", "enfermedades de transmision sexual"],
    "weak_keywords": ["get tested", "get checked", "tested", "checked", "something from my ex", "caught something", "burning when i pee", "hacerme la prueba"],
    "fields": {
      "fee": F("Low- or no-cost testing for chlamydia, gonorrhea, syphilis and HIV. Fees are on a sliding scale, from $20 and up depending on services, clinician and medication. Cash, credit/debit, Medicaid and Medicare accepted.",
               "Clinic Fees range from $20 and up depending on the services provided and Clinician seen, and/or Medication provided if applicable.", STD,
               "Pruebas de bajo o ningún costo para clamidia, gonorrea, sífilis y VIH. Tarifas en escala móvil, desde $20 según servicios, clínico y medicamentos. Se acepta efectivo, tarjeta, Medicaid y Medicare."),
      "documents": F("A photo ID is required to receive services.", "Please bring a Photo ID (required in order to receive services)", STD,
                     "Se requiere identificación con foto para recibir servicios."),
      "location": F("Central Health Center, 832 West Central Blvd., Orlando, FL 32805.", "832 West Central Blvd. Orlando, FL 32805", STD,
                    "Central Health Center, 832 West Central Blvd., Orlando, FL 32805."),
      "hours": F("Monday to Friday, 7:30 a.m. to 4 p.m., closed for lunch 12–1 p.m. (per the STD page). Arrive near opening; numbers are assigned quickly.",
                 "Monday – Friday, 7:30 a.m. – 4 p.m. Closed for lunch from 12 p.m. – 1 p.m.", STD,
                 "Lunes a viernes, 7:30 a.m. a 4 p.m., cerrado de 12 a 1 p.m. (según la página de ETS). Llegue temprano; los números se asignan rápido.",
                 note="The Central Health Center location page lists STD Services as 7:30 a.m. to 6 p.m.; confirm by phone.",
                 note_es="La página de ubicación indica 7:30 a.m. a 6 p.m.; confirme por teléfono."),
      "appointment": F("Walk-in, first come first served. The visit takes about 2–3 hours.", "This is a confidential walk in first come first serve basis only clinic.", STD,
                       "Sin cita, por orden de llegada. La visita dura unas 2–3 horas.",
                       note="The same page also says 'To schedule an appointment, call 407-858-1400', which conflicts with walk-in only.",
                       note_es="La misma página también dice que llame al 407-858-1400 para una cita, lo que contradice 'solo sin cita'."),
      "processing_time": F("Lab results take about 1 week and are given in person during clinic hours (or by coded text if you sign up).",
                           "you will go to the Lab for a blood draw and your test results will take approximately 1 week to be available", STD,
                           "Los resultados tardan aproximadamente 1 semana y se entregan en persona (o por mensaje codificado si se inscribe)."),
      "phone": F("407-858-1400 (per the STD page). The location page lists 407-858-1445 for STD Services.", "To schedule an appointment, call 407-858-1400 .", STD,
                 "407-858-1400 (según la página de ETS). La página de ubicación indica 407-858-1445."),
      "eligibility": F("Anyone; confidential. A sliding-fee eligibility application is offered at check-in.",
                       "You will be offered an application to determine eligibility for our sliding fee scale for payment of services provided", STD,
                       "Cualquier persona; confidencial. Se ofrece una solicitud de escala móvil al registrarse."),
      "how_to": F("Walk in to the Central Health Center with photo ID, check in at the intake window, take a number, see a counselor or nurse, then the lab.",
                  "After checking in at the intake window and completing your registration form, you will be given a number to be seen by a clinician", STD,
                  "Llegue al Central Health Center con identificación con foto, regístrese, tome un número, vea a un consejero o enfermero y luego el laboratorio."),
      "languages": GAP,
    },
    "gap_reasons": {"languages": "No language-assistance information."},
    "handoff": {"office": "STD Clinic, Central Health Center", "office_es": "Clínica de ETS, Central Health Center", "phone": "407-858-1400",
                "hours": "Mon–Fri 7:30 a.m.–4 p.m. (lunch 12–1)", "hours_es": "Lun–Vie 7:30 a.m.–4 p.m. (almuerzo 12–1)",
                "address": "832 West Central Blvd., Orlando, FL 32805", "bring": "Photo ID", "bring_es": "Identificación con foto", "url": STD},
  },
  {
    "id": "dental", "area": "clinic_services",
    "name": "Dental clinic (children; adults with Medicaid for emergencies)", "name_es": "Clínica dental (niños; adultos con Medicaid para emergencias)",
    "keywords": ["dental", "dentist", "teeth", "tooth", "toothache", "cleaning", "sealant", "sealants", "dental care", "dentista", "dientes", "muela", "dental clinic"],
    "fields": {
      "eligibility": F("Children receiving Medicaid (the Dental page says ages 2 through 20). Adults with Medicaid needing emergency dental care (pain) can contact the clinic. Adults without Medicaid get referral numbers.",
                       "Children ages 2 through 20 receiving Medicaid", DENTAL,
                       "Niños con Medicaid (la página Dental dice de 2 a 20 años). Adultos con Medicaid con emergencia dental (dolor) pueden comunicarse con la clínica. Adultos sin Medicaid reciben números de referencia.",
                       note="The Eligibility Requirements page says ages 4 to 18 on a sliding scale and 4 to 20 with Medicaid; confirm with the clinic.",
                       note_es="La página de Requisitos de Elegibilidad dice 4 a 18 años con escala móvil y 4 a 20 con Medicaid; confirme con la clínica."),
      "hours": F("Monday to Friday, 8 a.m. to 5 p.m. (closed for lunch noon–1 p.m. and on state holidays).",
                 "The dental clinic is open from 8 a.m. to 5 p.m., Monday through Friday (excluding State Holidays).", DENTAL,
                 "Lunes a viernes, 8 a.m. a 5 p.m. (cerrado de 12 a 1 p.m. y en días feriados estatales)."),
      "location": F("Hoffner Dental Clinic, 5449 S. Semoran Blvd., Suite 19B, Orlando, FL 32822.", "5449 S. Semoran Blvd., Suite 19B Orlando, FL 32822", DENTAL,
                    "Clínica Dental Hoffner, 5449 S. Semoran Blvd., Suite 19B, Orlando, FL 32822."),
      "phone": F("407-858-1478 (Dental page). The Hoffner location page lists 407-723-5264 for Dental.", "407-858-1478", DENTAL,
                 "407-858-1478 (página Dental). La página de ubicación Hoffner indica 407-723-5264."),
      "fee": F("Sliding-scale fees for children 4–18; Medicaid accepted.", "Children ages 4 to 18 – fees based on a sliding scale", ELIG,
               "Tarifas de escala móvil para niños de 4 a 18 años; se acepta Medicaid."),
      "documents": F("A birth certificate and/or court-appointed legal guardianship papers for each eligible child.",
                     "Must have Birth Certificate and / or court appointed legal guardianship for each eligible child.", ELIG,
                     "Acta de nacimiento y/o documentos de tutela legal para cada niño elegible."),
      "appointment": GAP, "processing_time": GAP, "how_to": GAP, "languages": GAP,
    },
    "gap_reasons": {"appointment": "No page says how to book a dental appointment."},
    "handoff": {"office": "Hoffner Dental Clinic", "office_es": "Clínica Dental Hoffner", "phone": "407-858-1478", "hours": "Mon–Fri 8 a.m.–5 p.m. (lunch 12–1)",
                "hours_es": "Lun–Vie 8 a.m.–5 p.m. (almuerzo 12–1)", "address": "5449 S. Semoran Blvd., Suite 19B, Orlando, FL 32822", "url": DENTAL},
  },
  {
    "id": "prenatal", "area": "clinic_services",
    "name": "Family planning and prenatal care", "name_es": "Planificación familiar y cuidado prenatal",
    "keywords": ["family planning", "birth control", "contraception", "prenatal", "pregnancy test", "pregnant", "pregnancy", "prenatal package",
                 "planificacion familiar", "anticonceptivo", "prenatal", "embarazo", "prueba de embarazo", "embarazada"],
    "fields": {
      "fee": F("Fees are based on eligibility (Medicaid, Family Planning Waiver or sliding scale); family planning is usually free for teens. If you don't qualify for Medicaid, the Prenatal Care package is $1500 (routine visits and labs), with a payment plan.",
               "The Prenatal Package is $1500.", ELIG,
               "Las tarifas dependen de la elegibilidad (Medicaid, Family Planning Waiver o escala móvil); suele ser gratis para adolescentes. Si no califica para Medicaid, el paquete prenatal cuesta $1500 (visitas y laboratorios de rutina), con plan de pagos."),
      "phone": F("407-858-1487 (Family Planning & Prenatal)", "Call 407-858-1487 for more information.", ELIG, "407-858-1487 (Planificación Familiar y Prenatal)"),
      "eligibility": F("Family planning: anyone of childbearing age. Prenatal: uninsured, underinsured or Medicaid-qualified pregnant women living in Orange County. Staff help apply for Presumptive Eligibility for Pregnant Women Medicaid.",
                       "Family planning services are available to every person of childbearing age.", FP,
                       "Planificación familiar: cualquier persona en edad fértil. Prenatal: embarazadas sin seguro, con seguro insuficiente o con Medicaid que vivan en Orange. El personal ayuda a solicitar Medicaid presuntivo para embarazadas."),
      "documents": F("Required: valid ID or passport. Requested: proof of address and proof of income for the last 4 weeks.", "Valid ID/Passport", FP,
                     "Requerido: identificación o pasaporte vigente. Solicitado: comprobante de domicilio e ingresos de las últimas 4 semanas."),
      "hours": F("Eligibility appointments Monday–Thursday, 7:30 a.m.–5:30 p.m. (Central Prenatal Express, Lila Mitchell, Lake Ellenor, Eastside).",
                 "offer eligibility appointments Monday through Thursday, 7:30 am – 5:30 pm.", ELIG,
                 "Citas de elegibilidad de lunes a jueves, 7:30 a.m.–5:30 p.m."),
      "location": F("South Side Health Center, 6101 Lake Ellenor Drive, Orlando, FL 32809 (Family Planning & Prenatal), and other sites.",
                    "6101 Lake Ellenor Drive, Orlando, FL 32809", SOUTH, "South Side Health Center, 6101 Lake Ellenor Drive, Orlando, FL 32809, y otros sitios."),
      "appointment": F("By appointment: call 407-858-1487.", "Call 407-858-1487 for more information and to schedule an appointment at a location near you!", FP,
                       "Con cita: llame al 407-858-1487."),
      "processing_time": F("Pregnancy test results are available immediately.", "Results are available immediately.", FP, "Los resultados de la prueba de embarazo están disponibles de inmediato."),
      "how_to": GAP, "languages": GAP,
    },
    "gap_reasons": {},
    "handoff": {"office": "Family Planning & Prenatal", "office_es": "Planificación Familiar y Prenatal", "phone": "407-858-1487", "hours": "Mon–Thu 7:30 a.m.–5:30 p.m.", "url": FP},
  },
  {
    "id": "medical_records", "area": "clinic_services",
    "name": "Medical records copies (including form 687)", "name_es": "Copias de expedientes médicos (incluido el formulario 687)",
    "weak_keywords": ["records", "record", "fax"],
    "keywords": ["medical records", "medical record", "copy of records", "copies of records", "687", "dh3203", "health information management",
                 "expediente medico", "expedientes medicos", "copia de expediente"],
    "fields": {
      "fee": F("$1 per printed page for the first 25 pages, then $0.25 per page. Clinical record (687) immunization forms are $15 per copy. No fee when sent directly to a provider, to Medicare/public programs, or to your patient portal.",
               "Copies of records are charged at $1 per printed page for the first 25 pages, then $0.25 for each additional printed page.", HIM,
               "$1 por página impresa las primeras 25 páginas, luego $0.25 por página. El formulario 687 de vacunas cuesta $15 por copia. Sin costo si se envía a un proveedor, a Medicare o a su portal de paciente."),
      "documents": F("Fill out every part of form DH3203 (Authorization to Disclose Confidential Information). If you mail it, add a copy of your valid photo ID.",
                     "Complete ALL sections of the Authorization to Disclose Confidential Information Form (DH3203)", HIM,
                     "Complete todas las secciones del formulario DH3203 e incluya copia de su identificación con foto si lo envía por correo."),
      "processing_time": F("Generally 5–10 business days; up to 15 days in exceptional cases.", "Requests are generally honored in 5-10 business days.", HIM,
                           "Generalmente 5–10 días hábiles; hasta 15 días en casos excepcionales."),
      "phone": F("407-858-1436 (Medical Records)", "Contact our medical records office at 407-858-1436 to schedule an appointment.", HIM, "407-858-1436 (Expedientes Médicos)"),
      "hours": F("Pick-up Monday to Friday, 8 a.m. to 5 p.m.", "you can arrange to pick them up from 8 a.m. to 5 p.m., Monday through Friday, at our office .", HIM, "Recogida de lunes a viernes, 8 a.m. a 5 p.m."),
      "location": F("Central Health Center Building 2, 807 West Church St., Orlando, FL 32805.", "807 West Church St., Orlando, FL 32805", VITAL_LOC),
      "eligibility": F("The patient, or a representative with their own valid photo ID, a notarized letter of permission and a copy of the patient's ID.",
                       "A notarized letter from you stating that they have permission to pick up the records on your behalf", HIM,
                       "El paciente, o un representante con su identificación, una carta notariada de permiso y copia de la identificación del paciente."),
      "how_to": F("Mail or hand-deliver the completed DH3203 form. Records can be mailed or picked up; records are not sent by email.", "Mail or hand deliver the completed form to our office .", HIM,
                  "Envíe por correo o entregue el formulario DH3203. Los expedientes se envían por correo o se recogen; no se envían por email."),
      "appointment": GAP, "languages": GAP,
    },
    "gap_reasons": {},
    "handoff": {"office": "Medical Records (Health Information Management)", "office_es": "Expedientes Médicos", "phone": "407-858-1436",
                "hours": "Mon–Fri 8 a.m.–5 p.m.", "address": "807 West Church St., Orlando, FL 32805", "url": HIM},
  },
  {
    "id": "general", "area": "general",
    "name": "DOH-Orange general information", "name_es": "Información general de DOH-Orange",
    "keywords": ["health department", "doh-orange", "doh orange", "main number", "main line", "main phone", "general", "christmas", "new year", "holiday", "holidays",
                 "departamento de salud", "navidad", "feriado"],
    "fields": {
      "phone": F("407-858-1400 (main line)", "407-858-1400", HOME, "407-858-1400 (línea principal)"),
      "hours": F("Most offices: Monday to Friday, 8 a.m. to 5 p.m. Offices close December 23–25 for Christmas and December 31 through January 1, 2027, for New Year's Day.",
                 "DOH-Orange offices will close December 23-25 for Christmas and December 31 through January 1, 2027, for New Year’s Day.", HOME,
                 "La mayoría de las oficinas: lunes a viernes, 8 a.m. a 5 p.m. Cerradas del 23 al 25 de diciembre y del 31 de diciembre al 1 de enero de 2027."),
      "location": F("Central Health Center, 832 West Central Blvd., Orlando, FL 32805 (main campus).", "832 West Central Blvd., Orlando, FL 32805", CENTRAL),
      "fee": GAP, "documents": GAP, "eligibility": GAP, "appointment": GAP, "processing_time": GAP, "how_to": GAP, "languages": GAP,
    },
    "gap_reasons": {},
    "handoff": {"office": "DOH-Orange main line", "office_es": "Línea principal de DOH-Orange", "phone": "407-858-1400", "hours": "Mon–Fri 8 a.m.–5 p.m.",
                "hours_es": "Lun–Vie 8 a.m.–5 p.m.", "url": HOME},
  },
]

# ---- Round 3: cards for services found in the whole-site crawl (Dec 12, 2026) ----
TB = f"{O}/programs-and-services/infectious-disease-services/tuberculosis/"
RABIES = f"{O}/programs-and-services/infectious-disease-services/rabies-prevention-program/"
NUISANCE = f"{O}/programs-and-services/environmental-public-health/sanitary-nuisances/"
HIV = f"{O}/programs-and-services/infectious-disease-services/area-7-hiv-aids-program/"
SUNSHINE = f"{O}/programs-and-services/infectious-disease-services/area-7-hiv-aids-program/sunshine-care-center/"
BBB = f"{O}/programs-and-services/clinical-and-nutrition-services/bellies-babies-and-beyond-bbb/bellies-babies-and-beyond-bbb/"
BBB_HOME = f"{O}/programs-and-services/clinical-and-nutrition-services/bellies-babies-and-beyond-bbb/"
EPI = f"{O}/programs-and-services/infectious-disease-services/epidemiology/"
NEW_CARDS = [
  {
    "id": "tb_clinic", "area": "clinic_services",
    "name": "Tuberculosis (TB) clinic", "name_es": "Clínica de tuberculosis (TB)",
    "keywords": ["tb", "tuberculosis", "tb clinic", "tb test", "tb testing", "ppd", "skin test", "quantiferon", "latent tb", "tuberculosis clinic", "pulmonology", "tuberculosis test"],
    "fields": {
      "phone": F("407-858-1446 (TB program)", "407-858-1446 Call for more information.", TB, "407-858-1446 (programa de TB)"),
      "hours": F("Monday to Friday, 8 a.m. to 5 p.m. Last patient seen at 3:30 p.m. Monday–Thursday and at 11 a.m. on Fridays (per the TB page).",
                 "The last patient will be seen at 3:30 p.m., Monday – Thursday", TB,
                 "Lunes a viernes, 8 a.m. a 5 p.m. Último paciente a las 3:30 p.m. de lunes a jueves y a las 11 a.m. los viernes (según la página de TB).",
                 note="The Central Health Center location page says the last patient is seen at 4 p.m. Monday–Thursday.",
                 note_es="La página de ubicación del Central Health Center dice que el último paciente se atiende a las 4 p.m. de lunes a jueves."),
      "location": F("Central Health Center, 832 West Central Blvd., Orlando, FL 32805 (listed as Pulmonology/Tuberculosis).", "832 West Central Blvd., Orlando, FL 32805", CENTRAL,
                    "Central Health Center, 832 West Central Blvd., Orlando, FL 32805."),
      "eligibility": GAP, "fee": GAP, "documents": GAP, "appointment": GAP, "processing_time": GAP, "how_to": GAP, "languages": GAP,
    },
    "gap_reasons": {"fee": "The TB page describes the disease and clinic hours but not testing costs, whether a TB test needs an appointment, or what to bring.",
                    "appointment": "No page says whether TB testing is walk-in or by appointment."},
    "handoff": {"office": "Tuberculosis program", "office_es": "Programa de tuberculosis", "phone": "407-858-1446", "hours": "Mon–Fri 8 a.m.–5 p.m.", "url": TB},
  },
  {
    "id": "rabies_bites", "area": "environmental_health",
    "name": "Animal bites and rabies", "name_es": "Mordeduras de animales y rabia",
    "keywords": ["rabies", "animal bite", "dog bite", "cat bite", "bitten", "bit me", "bit my", "scratched by", "bat in", "bat", "bats", "murcielago", "raccoon", "stray dog", "stray cat",
                 "report a bite", "mordida", "mordedura", "me mordio", "rabia"],
    "fields": {
      "how_to": F("If you were bitten or scratched, get medical care right away. Then report it to Orange County Animal Services (407-836-3111) and DOH-Orange (407-858-1420). You can also file an online report.",
                  "All incidents should be reported to Orange County Animal Services by calling 407-836-3111 and DOH-Orange 407-858-1420 .", RABIES,
                  "Si lo mordieron o arañaron, busque atención médica de inmediato. Luego repórtelo a Orange County Animal Services (407-836-3111) y a DOH-Orange (407-858-1420). También puede hacer un reporte en línea."),
      "phone": F("Orange County Animal Services 407-836-3111; DOH-Orange Epidemiology 407-858-1420.", "call Orange County Animal Services at 407-836-3111", RABIES,
                 "Orange County Animal Services 407-836-3111; Epidemiología de DOH-Orange 407-858-1420."),
      "processing_time": F("Reported animals are quarantined and observed for 10 days after the bite.",
                           "the animal is placed under quarantine for observation for 10 days following an exposure", RABIES,
                           "El animal reportado queda en cuarentena y observación por 10 días después de la mordida."),
      "eligibility": F("If an animal bit or scratched you, or its saliva got in a wound or in your eyes, nose or mouth, see a doctor right away and report it.",
                       "should seek immediate medical attention", RABIES,
                       "Toda persona mordida o arañada por un animal, o expuesta a su saliva por una herida, ojos, nariz o boca, debe buscar atención médica inmediata y reportarlo."),
      "fee": GAP, "documents": GAP, "location": GAP, "hours": GAP, "appointment": GAP, "languages": GAP,
    },
    "gap_reasons": {"fee": "No page says who pays for rabies shots after a bite or where to get them; the page says the program coordinates treatment."},
    "handoff": {"office": "DOH-Orange Epidemiology", "office_es": "Epidemiología de DOH-Orange", "phone": "407-858-1420", "hours": "Mon–Fri 8 a.m.–5 p.m.", "url": RABIES},
  },
  {
    "id": "sanitary_nuisance", "area": "environmental_health",
    "name": "Sanitary nuisance complaints (sewage, waste, odors)", "name_es": "Quejas de molestias sanitarias (aguas negras, basura, olores)",
    "keywords": ["sanitary nuisance", "nuisance", "raw sewage", "sewage", "sewage leak", "overflowing septic", "dead animal", "human waste", "foul odor", "bad smell",
                 "rats", "rat", "rodents", "roaches", "infestation", "trash piled", "piled up", "garbage piled", "ratas", "cucarachas", "breeding mosquitoes", "standing water", "mosquito", "mosquitoes", "flies", "mosquitos", "zancudos", "file a complaint", "complaint", "report my neighbor", "aguas negras", "malos olores", "queja"],
    "fields": {
      "how_to": F("Call Environmental Public Health at 407-858-1497 or email OrangeEPHSanitaryNuisance@FLHealth.gov. Staff investigate; if a nuisance is found, the owner gets a notice with time to fix it.",
                  "407-858-1497 Call if you have a concern about a possible sanitary nuisance.", NUISANCE,
                  "Llame a Salud Pública Ambiental al 407-858-1497 o escriba a OrangeEPHSanitaryNuisance@FLHealth.gov. El personal investiga; si hay una molestia, el dueño recibe un aviso con plazo para corregirla."),
      "eligibility": F("You can report raw sewage, garbage, dead animals, bad smells, broken septic tanks, sick animals, and anything that breeds flies or mosquitoes. (Florida Statute 386.041.)",
                       "investigates complaints regarding Sanitary Nuisances as defined in Florida Statute 386.041", NUISANCE,
                       "Incluye aguas negras sin tratar, basura, animales muertos, olores dañinos, tanques sépticos dañados, animales enfermos y condiciones que crían moscas o mosquitos (Estatuto de Florida 386.041)."),
      "phone": F("407-858-1497 (Environmental Public Health). Fax 407-228-1467 or 407-228-1468.", "407-858-1497 Fax: 407-228-1467 or 407-228-1468", NUISANCE,
                 "407-858-1497 (Salud Pública Ambiental). Fax 407-228-1467 o 407-228-1468."),
      "mailing_address": F("1001 Executive Center Drive, Suite 200, Orlando, FL 32803.", "Mailing Address 1001 Executive Center Drive, Suite 200 Orlando, FL 32803", NUISANCE),
      "location": F("Environmental Public Health: 1001 Executive Center Drive, Suite 200, Orlando, FL 32803.", "1001 Executive Center Drive – Suite 200, Orlando, FL 32803", EPH_LOC),
      "hours": F("Monday to Friday, 8 a.m. to 5 p.m.", "Monday | 8 a.m. – 5 p.m.", EPH_LOC, "Lunes a viernes, 8 a.m. a 5 p.m."),
      "fee": GAP, "documents": GAP, "appointment": GAP, "processing_time": GAP, "languages": GAP,
    },
    "gap_reasons": {"processing_time": "The page says a notice gives 'a reasonable time for correction' but not how soon a complaint is investigated."},
    "handoff": {"office": "Environmental Public Health", "phone": "407-858-1497", "hours": "Mon–Fri 8 a.m.–5 p.m.", "url": NUISANCE},
  },
  {
    "id": "hiv_care", "area": "clinic_services",
    "name": "HIV care (Sunshine Care Center)", "name_es": "Atención de VIH (Sunshine Care Center)",
    "keywords": ["hiv care", "living with hiv", "hiv positive", "hiv treatment", "hiv doctor", "ryan white", "adap", "aids drug assistance", "sunshine care",
                 "hiv medication", "aids", "prep", "pep", "atencion de vih", "tratamiento de vih"],
    "fields": {
      "eligibility": F("People living with HIV: primary and specialty medical care, the AIDS Drug Assistance Program (ADAP), case management, lab services, and help with housing and transportation. Financial eligibility for Ryan White services is determined on site.",
                       "Financial eligibility determination for Ryan White Services", SUNSHINE,
                       "Personas que viven con VIH: atención médica primaria y especializada, el Programa de Asistencia de Medicamentos para el SIDA (ADAP), manejo de casos, laboratorio y ayuda con vivienda y transporte. La elegibilidad financiera para Ryan White se determina en el lugar."),
      "location": F("Central Health Center, Building 1, 832 West Central Blvd., Orlando, FL 32805.",
                    "The Sunshine Care Center is located at Central Health Center, Building 1, 832 West Central Blvd. Orlando, FL 32805.", SUNSHINE,
                    "Central Health Center, Edificio 1, 832 West Central Blvd., Orlando, FL 32805."),
      "phone": F("407-858-1437. 24/7 emergency contact for patients: 321-230-7410.", "For more information, call 407-858-1437 .", SUNSHINE,
                 "407-858-1437. Contacto de emergencia 24/7 para pacientes: 321-230-7410."),
      "hours": F("Monday to Friday, 7:30 a.m. to 5:30 p.m.", "Monday | 7:30 a.m. – 5:30 p.m.", CENTRAL, "Lunes a viernes, 7:30 a.m. a 5:30 p.m."),
      "how_to": F("For PrEP or PEP, the HIV program page links a statewide locator to find a provider; for HIV testing, see the STD clinic or order a free at-home kit.",
                  "Find locations near you that can provide pre and post-exposure prophylaxis.", HIV,
                  "Para PrEP o PEP, la página del programa de VIH enlaza un buscador estatal de proveedores; para la prueba de VIH, vea la clínica de ETS o pida una prueba gratis para la casa."),
      "fee": GAP, "documents": GAP, "appointment": GAP, "processing_time": GAP, "languages": GAP,
    },
    "gap_reasons": {"documents": "No page lists what new Sunshine Care patients need to bring for the Ryan White eligibility determination."},
    "handoff": {"office": "Sunshine Care Center", "phone": "407-858-1437", "hours": "Mon–Fri 7:30 a.m.–5:30 p.m.", "url": SUNSHINE},
  },
  {
    "id": "parent_classes", "area": "clinic_services",
    "name": "Childbirth, new-parent and car seat classes", "name_es": "Clases de parto, padres nuevos y asientos de auto",
    "keywords": ["childbirth class", "birthing class", "lamaze", "car seat", "car seat class", "boot camp for new dads", "new dad", "dads class", "parenting class",
                 "bellies babies", "safe ride", "safe sleep class", "infant cpr", "prenatal class", "clase de parto", "asiento de auto", "silla de auto"],
    "fields": {
      "eligibility": F("Childbirth classes for expectant parents (four-evening series, or a one-day Saturday class in English or Spanish), Boot Camp for New Dads, the 24/7 Dad program, Safe Ride 4 Babies car seat class, and W.I.S.E. maternal health classes.",
                       "This is a four-evening class series that covers signs of labor", BBB,
                       "Clases de parto para futuros padres (serie de cuatro noches, o una clase de un sábado en inglés o español), Boot Camp for New Dads, el programa 24/7 Dad, la clase de asientos de auto Safe Ride 4 Babies y clases W.I.S.E. de salud materna."),
      "fee": F("Car seat class: $35, and participants receive a new convertible car seat (valued at $90).",
               "Cost is $35, participants receive a new (Evenflo SureRide/Titan 65) convertible seat, valued at $90.", BBB,
               "Clase de asientos de auto: $35, y cada participante recibe un asiento convertible nuevo (valorado en $90)."),
      "appointment": F("Advance registration is required; register online from the Bellies, Babies & Beyond page.", "A one-day class is also offered on Saturdays. Advanced registration is required.", BBB,
                       "Se requiere inscripción previa; inscríbase en línea desde la página de Bellies, Babies & Beyond."),
      "how_to": F("Register online from the class page. Expecting dads can also register for Boot Camp for New Dads by calling 407-276-6816.",
                  "Expecting dads can register online or with Fatherhood Coordinator Luc Desir at 407-276-6816 .", BBB,
                  "Inscríbase en línea desde la página de clases. Los futuros papás también pueden inscribirse en Boot Camp for New Dads llamando al 407-276-6816."),
      "location": F("Classes are held at various locations around the county.", "Classes are held at various locations throughout the county.", BBB,
                    "Las clases se dan en varios lugares del condado."),
      "languages": F("The one-day Saturday childbirth class and the car seat class are offered in English and Spanish.", "Register for English Class Register for Spanish Class", BBB,
                     "La clase de parto de un sábado y la clase de asientos de auto se ofrecen en inglés y español."),
      "phone": F("407-723-5292 (Bellies, Babies, and Beyond program)", "407-723-5292 Call for more information about the BBB Program.", BBB_HOME, "407-723-5292 (programa Bellies, Babies, and Beyond)"),
      "documents": GAP, "hours": GAP, "processing_time": GAP,
    },
    "buried": {"phone": "The classes page gives a phone number only for the dads' class. The program's main number is on a different page."},
    "handoff": {"office": "Bellies, Babies, and Beyond program", "office_es": "Programa Bellies, Babies, and Beyond", "phone": "407-723-5292", "hours": "Mon–Fri 8 a.m.–5 p.m.", "url": BBB},
  },
  {
    "id": "disease_reporting", "area": "clinic_services",
    "name": "Report food poisoning or a disease outbreak (Epidemiology)", "name_es": "Reportar intoxicación alimentaria o un brote (Epidemiología)",
    "weak_keywords": ["restaurant", "restaurante", "diarrhea", "vomiting", "ate at", "sick after eating"],
    "keywords": ["food poisoning", "foodborne illness", "got sick after eating", "sick from a restaurant", "outbreak", "epidemiology", "reportable disease",
                 "report a disease", "dead bird", "sick bird", "restaurant complaint", "hotel complaint", "intoxicacion alimentaria", "brote"],
    "fields": {
      "how_to": F("Use the online forms on the Epidemiology page. There is one to report food poisoning, one for a complaint about a health care facility, one for a hotel or restaurant, and one for a sick or dead bird.",
                  "Report a foodborne illness", EPI,
                  "La página de Epidemiología enlaza formularios en línea para reportar una enfermedad transmitida por alimentos, quejarse de un centro de salud, de un hotel o restaurante, o reportar un ave enferma o muerta."),
      "phone": F("407-858-1420 (Epidemiology). For an urgent reportable disease or outbreak after hours, call this number and follow the prompts for on-call staff.",
                 "call 407-858-1420 and follow the prompts to access health department on-call staff", EPI,
                 "407-858-1420 (Epidemiología). Para una enfermedad reportable urgente o un brote fuera de horario, llame a este número y siga las opciones para el personal de guardia."),
      "eligibility": F("Anyone can report a suspected foodborne illness or complaint; licensed practitioners and labs are required by law to report notifiable diseases.",
                       "Licensed medical practitioners shall immediately report diseases of public health significance", EPI,
                       "Cualquier persona puede reportar una posible enfermedad por alimentos o una queja; los profesionales con licencia y laboratorios deben reportar por ley las enfermedades de notificación obligatoria."),
      "fee": GAP, "documents": GAP, "location": GAP, "hours": GAP, "appointment": GAP, "processing_time": GAP, "languages": GAP,
    },
    "gap_reasons": {"processing_time": "No page says what happens after a foodborne illness report or whether the reporter is contacted."},
    "handoff": {"office": "DOH-Orange Epidemiology", "office_es": "Epidemiología de DOH-Orange", "phone": "407-858-1420", "hours": "Mon–Fri 8 a.m.–5 p.m.", "url": EPI},
  },
]
cards[-1:-1] = NEW_CARDS

EPH_P = f"{O}/programs-and-services/environmental-public-health/"
SHARPS = EPH_P + "biomedical-waste-program/sharps-disposal-program/"
TATTOO = EPH_P + "tattoo-establishment-and-artists/"
PIERCING = EPH_P + "body-piercing/"
FOOD = EPH_P + "food-hygiene/"
AIR = EPH_P + "indoor-air-quality/"
BCC = f"{O}/programs-and-services/clinical-and-nutrition-services/breast-and-cervical-cancer-early-detection-program/"
REFUGEE = f"{O}/programs-and-services/clinical-and-nutrition-services/refugee-health-services/"
NEW_CARDS += [
  {
    "id": "sharps_disposal", "area": "environmental_health",
    "name": "Disposing of used needles (sharps)", "name_es": "Desecho de agujas usadas",
    "keywords": ["sharps", "needles", "needle disposal", "syringes", "insulin needles", "used needles", "sharps container", "dispose of needles", "agujas", "jeringas"],
    "fields": {
      "how_to": F("Take used needles in an approved, sealed sharps container to one of the participating drop-off sites (listed in a PDF on the Sharps Disposal page) during its hours, and hand it to staff. Never put a sharps container in household trash.",
                  "Do not bring sharps to the disposal sites in anything other than the approved sharps containers provided by the site.", SHARPS,
                  "Lleve las agujas usadas en un contenedor aprobado y sellado a uno de los sitios participantes (en un PDF de la página de desecho de agujas) en su horario y entréguelo al personal. Nunca ponga un contenedor de agujas en la basura de la casa."),
      "fee": F("Free: participating sites accept sharps at no cost to residents.", "Each of the participating disposal sites has volunteered to provide this service to the community free of any cost to you.", SHARPS,
               "Gratis: los sitios participantes aceptan agujas sin costo para los residentes."),
      "phone": F("407-858-1497 (Environmental Public Health)", "407-858-1497", SHARPS, "407-858-1497 (Salud Pública Ambiental)"),
      "location": F("The Sharps Disposal page has a PDF list of drop-off sites. It is called 'Listing Facilities that Voluntarily Accept Waste Sharps'.", "The disposal program is made possible by the participation of the facilities that accept waste sharps .", SHARPS,
                    "Los sitios participantes aparecen en el PDF de instalaciones que aceptan agujas en la página de desecho de agujas."),
      "eligibility": GAP, "documents": GAP, "hours": GAP, "appointment": GAP, "processing_time": GAP, "languages": GAP,
    },
    "gap_reasons": {"hours": "Drop-off hours vary by site and are only in the PDF list, not on the page."},
    "handoff": {"office": "Environmental Public Health", "phone": "407-858-1497", "hours": "Mon–Fri 8 a.m.–5 p.m.", "url": SHARPS},
  },
  {
    "id": "tattoo_piercing", "area": "environmental_health",
    "name": "Tattoo and body-piercing permits and inspections", "name_es": "Permisos e inspecciones de tatuajes y perforaciones",
    "keywords": ["tattoo", "tattoos", "tattoo license", "tattoo artist", "tattoo shop", "body piercing", "piercing", "piercing shop", "tatuaje", "tatuajes", "perforaciones"],
    "fields": {
      "how_to": F("Contact your county health department for tattoo licensing and permits: Environmental Public Health, 407-858-1497. Florida licenses both artists and shops. The state tattooing page links the requirements for each, the required courses and guest-artist registration.",
                  "For licensing and permits, contact your local county health department.", STATE_TATTOO,
                  "Para licencias y permisos de tatuaje, comuníquese con Salud Pública Ambiental al 407-858-1497. Florida exige licencia para artistas y para estudios. La página estatal enlaza los requisitos, los cursos obligatorios y el registro de artistas invitados."),
      "eligibility": F("DOH-Orange permits and inspects tattoo facilities and permits tattoo artists in Orange County; body-piercing salons are inspected every year and piercers need annual safety and sterilization training.",
                       "The Florida Department of Health in Orange County conducts permitting and inspections of tattooing facilities in Orange County and permitting of tattoo artists to prevent the spread of bloodborne disease.", TATTOO,
                       "DOH-Orange otorga permisos e inspecciona establecimientos de tatuajes y da permisos a tatuadores en el condado de Orange; los salones de perforación se inspeccionan cada año y los perforadores necesitan capacitación anual."),
      "phone": F("407-858-1497 (Environmental Public Health)", "407-858-1497", TATTOO, "407-858-1497 (Salud Pública Ambiental)"),
      "location": F("Environmental Public Health: 1001 Executive Center Drive, Suite 200, Orlando, FL 32803.", "1001 Executive Center Drive – Suite 200, Orlando, FL 32803", EPH_LOC),
      "hours": F("Monday to Friday, 8 a.m. to 5 p.m.", "Monday | 8 a.m. – 5 p.m.", EPH_LOC, "Lunes a viernes, 8 a.m. a 5 p.m."),
      "fee": GAP, "documents": GAP, "appointment": GAP, "processing_time": GAP, "languages": GAP,
    },
    "buried": {"how_to": "The county tattoo page has no application steps, fees or course requirements. They are only linked from the state site."},
    "gap_reasons": {},
    "handoff": {"office": "Environmental Public Health", "phone": "407-858-1497", "hours": "Mon–Fri 8 a.m.–5 p.m.", "url": TATTOO},
  },
  {
    "id": "food_hygiene", "area": "environmental_health",
    "name": "Food safety inspections (schools, facilities, bars)", "name_es": "Inspecciones de alimentos (escuelas, instalaciones, bares)",
    "keywords": ["food hygiene", "food safety", "food inspection", "school cafeteria", "cafeteria", "food permit", "kitchen inspection", "concession", "inspeccion de alimentos", "church kitchen", "church kitchens", "kitchens", "school lunch"],
    "fields": {
      "eligibility": F("DOH regulates food service in schools, residential facilities, after-school meal programs, jails, civic and fraternal clubs, snack-only theaters, and bars that don't serve food. It does not regulate food areas of hospitals, nursing homes, child care centers, group homes, churches or other non-profits.",
                       "The Florida Department of Health does not have regulatory authority over the food areas of hospitals, nursing homes, childcare facilities, group homes, churches, and other non-profit organizations.", FOOD,
                       "El DOH regula la comida en escuelas, instalaciones residenciales, programas de comidas después de clases, cárceles, clubes cívicos, teatros que solo venden bocadillos y bares sin comida. No regula hospitales, asilos, guarderías, hogares grupales, iglesias ni otras organizaciones sin fines de lucro."),
      "phone": F("407-858-1497 (Environmental Public Health)", "407-858-1497", FOOD, "407-858-1497 (Salud Pública Ambiental)"),
      "location": F("Environmental Public Health: 1001 Executive Center Drive, Suite 200, Orlando, FL 32803.", "1001 Executive Center Drive – Suite 200, Orlando, FL 32803", EPH_LOC),
      "how_to": GAP, "fee": GAP, "documents": GAP, "hours": GAP, "appointment": GAP, "processing_time": GAP, "languages": GAP,
    },
    "gap_reasons": {"how_to": "The Food Hygiene page lists what DOH regulates but not who handles restaurants or how to file a food complaint (that link is on the Epidemiology page)."},
    "handoff": {"office": "Environmental Public Health", "phone": "407-858-1497", "hours": "Mon–Fri 8 a.m.–5 p.m.", "url": FOOD},
  },
  {
    "id": "indoor_air", "area": "environmental_health",
    "name": "Mold, radon and indoor air questions", "name_es": "Moho, radón y calidad del aire interior",
    "keywords": ["mold", "mould", "black mold", "radon", "indoor air", "air quality", "carbon monoxide", "moho", "hongos", "calidad del aire"],
    "fields": {
      "eligibility": F("DOH does not test for mold. The Indoor Air program gives guidance by phone on mold, radon and carbon monoxide concerns in homes, schools and public buildings.",
                       "The Florida Department of Health does not provide mold testing.", AIR,
                       "El DOH no hace pruebas de moho. El programa de aire interior orienta por teléfono sobre moho, radón y monóxido de carbono en casas, escuelas y edificios públicos."),
      "phone": F("Orange County indoor air contact: 407-289-9715.", "Orange | Andel Gokool 407-289-9715", AIR, "Contacto de aire interior del condado de Orange: 407-289-9715."),
      "how_to": GAP, "fee": GAP, "documents": GAP, "location": GAP, "hours": GAP, "appointment": GAP, "processing_time": GAP, "languages": GAP,
    },
    "gap_reasons": {},
    "handoff": {"office": "Environmental Public Health", "phone": "407-858-1497", "hours": "Mon–Fri 8 a.m.–5 p.m.", "url": AIR},
  },
  {
    "id": "breast_cervical_screening", "area": "clinic_services",
    "name": "Free or low-cost mammograms and Pap tests", "name_es": "Mamografías y Papanicolaou gratis o de bajo costo",
    "weak_keywords": ["breast", "lump", "seno", "mama"],
    "keywords": ["mammogram", "mammograms", "pap smear", "pap test", "breast cancer", "cervical cancer", "breast exam", "cancer screening", "pelvic exam",
                 "mamografia", "papanicolaou", "cancer de mama", "cancer de seno"],
    "fields": {
      "eligibility": F("Women ages 40–64 who are low income and uninsured. Note: if you had a mammogram anywhere in the last year, the program can't help until a year has passed.",
                       "provides no-cost or low cost exams for women between the ages of 40-64 years old, low income, and uninsured", BCC,
                       "Mujeres de 40 a 64 años con bajos ingresos y sin seguro. Si se hizo una mamografía en el último año, el programa no puede ayudar hasta que pase un año."),
      "fee": F("No cost or low cost; the program schedules and authorizes payment for screenings and related tests for one year.", "we will schedule and authorize payment for all your appointments for breast and cervical cancer screenings", BCC,
               "Sin costo o de bajo costo; el programa programa y autoriza el pago de las pruebas por un año."),
      "how_to": F("Fill out the application packet (English, Spanish or Haitian Creole) linked on the program page. Once it's received, staff call to say whether you qualify and make your first appointment.",
                  "Once we receive your completed application, we will call you to let you know if you qualify and to make your first appointment.", BCC,
                  "Llene la solicitud (inglés, español o criollo haitiano) en la página del programa. Al recibirla, el personal le llama para decirle si califica y darle su primera cita."),
      "languages": F("Application packet in English, Spanish and Haitian Creole.", "Florida Breast and Cervical Cancer Early Detection Program Application Packet | Haitian Creole | Spanish", BCC,
                     "Solicitud en inglés, español y criollo haitiano."),
      "phone": GAP, "documents": GAP, "location": GAP, "hours": GAP, "appointment": GAP, "processing_time": GAP,
    },
    "gap_reasons": {"phone": "The program page has no direct phone number or address for returning the application; only the main line appears."},
    "handoff": {"office": "DOH-Orange main line", "office_es": "Línea principal de DOH-Orange", "phone": "407-858-1400", "hours": "Mon–Fri 8 a.m.–5 p.m.", "url": BCC},
  },
  {
    "id": "refugee_health", "area": "clinic_services",
    "name": "Refugee health assessments and vaccines", "name_es": "Evaluación de salud y vacunas para refugiados",
    "keywords": ["refugee", "refugees", "asylee", "asylum", "parolee", "refugee health", "i-94", "cuban entrant", "haitian entrant", "refugiado", "refugiados", "asilo"],
    "fields": {
      "eligibility": F("Refugees, asylees, Cuban and Haitian asylum applicants and entrants (including parolees), Amerasians, Iraqi/Afghan special immigrants, and certain trafficking victims.",
                       "Cuban and Haitian Entrants (including parolees)", REFUGEE,
                       "Refugiados, asilados, solicitantes de asilo y entrantes cubanos y haitianos (incluidos parolees), amerasiáticos, inmigrantes especiales iraquíes/afganos y ciertas víctimas de trata."),
      "appointment": F("Walk in during regular business hours for the vaccines needed to complete the health assessment.", "please walk-in to the Central Health Center, Building 1 during our regular business hours", REFUGEE,
                       "Venga sin cita en horario regular para las vacunas que necesita para completar la evaluación."),
      "location": F("Central Health Center, 832 West Central Blvd., Suite 212, Orlando, FL 32805.", "832 West Central Blvd., Suite 212 Orlando, FL 32805", REFUGEE,
                    "Central Health Center, 832 West Central Blvd., Suite 212, Orlando, FL 32805."),
      "hours": F("Monday to Friday, 8 a.m. to 5 p.m.", "Monday – Friday, 8 a.m. – 5 p.m.", REFUGEE, "Lunes a viernes, 8 a.m. a 5 p.m."),
      "documents": F("Your I-94, passport, Notice to Appear (Form I-862) and any other immigration documents.", "Homeland Security Notice to Appear Form I-862", REFUGEE,
                     "Su I-94, pasaporte, Aviso de Comparecencia (Formulario I-862) y otros documentos de inmigración."),
      "phone": F("407-723-5004", "407-723-5004 OrangeCHD-Feedback@FLHealth.gov", REFUGEE),
      "fee": GAP, "how_to": GAP, "processing_time": GAP, "languages": GAP,
    },
    "gap_reasons": {},
    "handoff": {"office": "Refugee Health (Central Health Center)", "phone": "407-723-5004", "hours": "Mon–Fri 8 a.m.–5 p.m.", "url": REFUGEE},
  },
]
cards[-1:-1] = NEW_CARDS[6:]

# ---- Round 4: one card listing every office, each address quoted from its own location page ----
def SITE(name, services, address, quote, slug, phone, name_es=None, services_es=None):
    return {"name": name, "name_es": name_es or name, "services": services, "services_es": services_es or services, "address": address, "phone": phone,
            "quote": quote, "source": f"{O}/location/{slug}/"}
LOCATIONS = {
    "id": "locations", "area": "general",
    "name": "DOH-Orange offices and what each one does", "name_es": "Oficinas de DOH-Orange y qué hace cada una",
    "keywords": ["locations", "all offices", "list of offices", "your offices", "all locations", "nearest office", "closest office", "nearest", "closest", "near me", "which office", "other locations", "other offices",
                 "apopka", "ocoee", "eastside", "east orlando", "east colonial", "south side", "southside", "lake ellenor", "hoffner", "semoran", "lila mitchell", "winter garden",
                 "oficinas", "ubicaciones", "mas cercana", "cerca de mi", "sucursales"],
    "sites": [
        SITE("Central Health Center, Building 1", "shots, STD testing, TB, HIV care, refugee health", "832 West Central Blvd., Orlando, FL 32805",
             "Physical Address: 832 West Central Blvd., Orlando, FL 32805", "central-health-center-building-1", "407-858-1400",
             services_es="vacunas, pruebas de ETS, TB, atención de VIH, salud de refugiados"),
        SITE("Vital Statistics (Central Health Center, Building 2)", "birth and death certificates", "807 West Church St., Orlando, FL 32805",
             "Physical Address: 807 West Church St., Orlando, FL 32805", "vital-statistics-central-health-center-building-2", "407-858-1460",
             services_es="actas de nacimiento y defunción"),
        SITE("South Side Health Center", "family planning and prenatal, epidemiology, WIC", "6101 Lake Ellenor Drive, Orlando, FL 32809",
             "Physical Address: 6101 Lake Ellenor Drive, Orlando, FL 32809", "south-side-health-center", "407-858-1400",
             services_es="planificación familiar y prenatal, epidemiología, WIC"),
        SITE("Hoffner Health Center", "children's dental, WIC", "5449 South Semoran Blvd. (Dental Suite 19B, WIC Suite 18C), Orlando, FL 32822",
             "Physical Address: 5449 South Semoran Blvd.", "hoffner-health-center", "407-858-1479", services_es="dental para niños, WIC"),
        SITE("Environmental Public Health", "septic, wells, pools, complaints, permits", "1001 Executive Center Drive, Suite 200, Orlando, FL 32803",
             "Physical Address: 1001 Executive Center Drive – Suite 200, Orlando, FL 32803", "environmental-public-health", "407-858-1497",
             services_es="sépticos, pozos, piscinas, quejas, permisos"),
        SITE("Ocoee Service Center", "environmental health services, parent classes", "475 Story Road, Suite 1, Ocoee, FL 34761",
             "Physical Address: 475 Story Road, Suite-1, Ocoee, FL 34761", "ocoee-service-center", "407-723-5292",
             services_es="servicios de salud ambiental, clases para padres"),
        SITE("Apopka Health Center", "WIC only", "1111 North Rock Springs Road, Apopka, FL 32712",
             "Physical Address: 1111 North Rock Springs Road, Apopka, FL 32712", "apopka-health-center", "407-858-1494", services_es="solo WIC"),
        SITE("Eastside Health Center", "WIC only", "12050 East Colonial Drive, Building A, Orlando, FL 32826",
             "Physical Address: 12050 East Colonial Drive – Building A, Orlando, FL 32826", "eastside-health-center", "407-858-1494", services_es="solo WIC"),
        SITE("Lila Mitchell Health Center", "WIC only", "5151 Raleigh St., Suite B, Orlando, FL 32811",
             "Physical Address: 5151 Raleigh St., Suite-B, Orlando, FL 32811", "lila-mitchell-health-center", "407-723-5004", services_es="solo WIC"),
    ],
    "fields": {
        "phone": F("407-858-1400 (main line)", "407-858-1400", HOME, "407-858-1400 (línea principal)"),
        "hours": F("Most offices: Monday to Friday, 8 a.m. to 5 p.m.", "Monday | 8 a.m. – 5 p.m.", CENTRAL, "La mayoría de las oficinas: lunes a viernes, 8 a.m. a 5 p.m."),
    },
    "gap_reasons": {},
    "handoff": {"office": "DOH-Orange main line", "office_es": "Línea principal de DOH-Orange", "phone": "407-858-1400", "hours": "Mon–Fri 8 a.m.–5 p.m.", "url": f"{O}/locations/"},
}
cards[-1:-1] = [LOCATIONS]

# Everyday wording residents use for each service, on top of the names on the pages.
EVERYDAY = {
 "birth_certificate": [
  "mi acta",
  "perdi mi acta",
  "born here",
  "born in florida",
  "born in orlando",
  "proof of birth",
  "proof i was born",
  "papers from when i was born",
  "acta de mi hijo"
 ],
 "death_certificate": [
  "dad passed",
  "mom passed",
  "father passed",
  "mother passed",
  "husband passed",
  "wife passed",
  "grandma passed",
  "grandpa passed",
  "brother passed",
  "sister passed",
  "mama que murio",
  "papa que murio",
  "esposo que murio",
  "esposa que murio",
  "proof of death",
  "proof he died",
  "proof she died"
 ],
 "school_immunization_form": [
  "starts school",
  "starting school",
  "pre-k",
  "prek",
  "vpk"
 ],
 "medical_records": [
  "proof of my vaccine",
  "proof of vaccination",
  "old test paperwork",
  "my old records",
  "my old test",
  "shot history",
  "my shot record",
  "my shot records",
  "my vaccine records",
  "my immunization records",
  "lost my shot records",
  "vaccine history",
  "immunization history",
  "my chart",
  "copy of my chart",
  "records sent",
  "historial de vacunas",
  "historial medico"
 ],
 "septic": [
  "cesspool",
  "drain field smell"
 ],
 "well_water": [
  "water smells",
  "water tastes",
  "water is brown",
  "brown water",
  "tap water",
  "test my water",
  "water tested",
  "sulfur smell"
 ],
 "std_clinic": [
  "without protection",
  "without a condom",
  "had sex",
  "arde al orinar",
  "ardor al orinar",
  "condom broke",
  "condom",
  "unprotected sex",
  "herpes",
  "genital",
  "hooked up",
  "burns when i pee",
  "hurts to pee",
  "se rompio el condon",
  "sin proteccion"
 ],
 "dental": [
  "cavity",
  "cavities",
  "gums",
  "wisdom tooth",
  "braces",
  "root canal",
  "caries",
  "dolor de muela"
 ],
 "prenatal": [
  "having a baby",
  "expecting a baby",
  "missed my period",
  "missed period",
  "late period",
  "the pill",
  "birth control pill",
  "iud",
  "depo",
  "plan b",
  "morning after",
  "morning-after",
  "ultrasound",
  "obgyn",
  "ob-gyn",
  "voy a tener un bebe",
  "pastillas anticonceptivas"
 ],
 "tb_clinic": [
  "coughing for weeks",
  "cough for weeks",
  "coughing for a month",
  "night sweats",
  "chest xray for tb",
  "tb shot",
  "tos por semanas"
 ],
 "sanitary_nuisance": [
  "toilet water",
  "neighbor's toilet",
  "sewer",
  "sewer water",
  "sewage smell",
  "smells terrible",
  "hoarding",
  "roach",
  "bed bugs",
  "bedbugs",
  "maggots",
  "neighbor's yard",
  "chinches",
  "huele mal"
 ],
 "rabies_bites": [
  "dog bit",
  "cat bit",
  "got bit",
  "got bitten",
  "animal bit",
  "squirrel",
  "possum",
  "scratched me",
  "me mordio",
  "mordio"
 ],
 "hiv_care": [
  "positive for hiv",
  "hiv meds",
  "hiv medicine",
  "medicina para el vih",
  "hiv clinic",
  "truvada",
  "descovy",
  "exposed to hiv",
  "clinica de vih"
 ],
 "disease_reporting": [
  "threw up after",
  "throwing up after",
  "sick after a buffet",
  "sick after dinner",
  "got food poisoning",
  "sick after a restaurant",
  "bad food",
  "made me sick",
  "everyone got sick"
 ],
 "sharps_disposal": [
  "insulin syringes",
  "throw away needles",
  "old needles",
  "lancets",
  "epipen",
  "found a needle"
 ],
 "indoor_air": [
  "black stuff growing",
  "black spots on the wall",
  "black spots",
  "mildew",
  "musty",
  "fungus on the wall",
  "humedad"
 ],
 "breast_cervical_screening": [
  "lump in my breast",
  "breast lump",
  "pap",
  "bulto en el seno"
 ],
 "travel_vaccines": [
  "flying to",
  "trip to",
  "vacation to",
  "going abroad",
  "traveling to",
  "travelling",
  "going to africa",
  "malaria"
 ],
 "refugee_health": [
  "llego de cuba",
  "llegue de cuba",
  "llegamos de cuba",
  "llego de haiti",
  "llego de venezuela",
  "arrived from cuba",
  "arrived from haiti",
  "arrived from venezuela",
  "just arrived in the country",
  "humanitarian parole",
  "asylum seeker"
 ],
 "food_hygiene": [
  "the kitchen",
  "kitchen at",
  "cafeteria food",
  "school kitchen"
 ]
}
for _c in cards:
    _c["keywords"] = _c["keywords"] + [w for w in EVERYDAY.get(_c["id"], []) if w not in _c["keywords"]]

# Example questions per service (and some that aren't ours) for the closest-example matcher in engine/answer.mjs.
_ex = json.loads((Path(__file__).resolve().parent / "examples.json").read_text())
for _c in cards:
    if _c["id"] == "general":
        _c["not_ours"] = _ex["not_ours"]
    elif _c["id"] in _ex["examples"]:
        _c["examples"] = _ex["examples"][_c["id"]]

# Structured weekly schedule (from the hours fields above) for open-now status.
WEEKDAYS = [1, 2, 3, 4, 5]
SCHEDULES = {
    "birth_certificate": {"days": WEEKDAYS, "open": "08:00", "close": "17:00"},
    "death_certificate": {"days": WEEKDAYS, "open": "08:00", "close": "17:00"},
    "immunizations": {"days": WEEKDAYS, "open": "08:00", "close": "16:00"},
    "school_immunization_form": {"days": WEEKDAYS, "open": "08:00", "close": "16:00"},
    "septic": {"days": WEEKDAYS, "open": "08:00", "close": "17:00"},
    "well_water": {"days": WEEKDAYS, "open": "08:00", "close": "17:00"},
    "pools": {"days": WEEKDAYS, "open": "08:00", "close": "17:00"},
    "std_clinic": {"days": WEEKDAYS, "open": "07:30", "close": "16:00"},
    "dental": {"days": WEEKDAYS, "open": "08:00", "close": "17:00"},
    "prenatal": {"days": [1, 2, 3, 4], "open": "07:30", "close": "17:30"},
    "medical_records": {"days": WEEKDAYS, "open": "08:00", "close": "17:00"},
    "general": {"days": WEEKDAYS, "open": "08:00", "close": "17:00"},
    "tb_clinic": {"days": WEEKDAYS, "open": "08:00", "close": "17:00"},
    "sanitary_nuisance": {"days": WEEKDAYS, "open": "08:00", "close": "17:00"},
    "hiv_care": {"days": WEEKDAYS, "open": "07:30", "close": "17:30"},
    "tattoo_piercing": {"days": WEEKDAYS, "open": "08:00", "close": "17:00"},
    "refugee_health": {"days": WEEKDAYS, "open": "08:00", "close": "17:00"},
}
# Holiday closures from the homepage news item ("December 23-25 ... December 31 through January 1, 2027").
CLOSURES = [{"from": "2026-12-23", "to": "2026-12-25", "source": HOME}, {"from": "2026-12-31", "to": "2027-01-01", "source": HOME}]

for c in cards:
    if c["id"] in SCHEDULES:
        c["schedule"] = SCHEDULES[c["id"]]
    if c["id"] == "general":
        c["closures"] = CLOSURES
for c in cards:
    c["last_verified"] = VERIFIED
    for f in FIELDS:
        c["fields"].setdefault(f, GAP)

out = Path(__file__).resolve().parent / "cards.json"
out.write_text(json.dumps(cards, indent=1, ensure_ascii=False))
print(f"wrote {len(cards)} cards -> {out}")
