const REQUIRED_VALUATION_FIELDS = [
  ["basis", "Укажите документ или источник, на котором основана оценка.", "awb-basis"],
  ["valuationSource", "Укажите источник оценочных данных или котировки.", "awb-source"],
  ["valuationMethod", "Выберите метод оценки.", "awb-method"],
  ["valuationDate", "Укажите дату проведения оценки.", "awb-valuation-date"],
  ["asOfDate", "Укажите дату актуальности оценочного значения.", "awb-date"],
];

const VALUATION_EVIDENCE_READY_STATUSES = new Set([
  "Документы получены",
  "Подтверждено ответственным",
]);

function isCalendarDate(value) {
  if (typeof value !== "string" || !/^\\d{4}-\\d{2}-\\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00.000Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Inventory-only records remain valid; monetary values require traceable evidence. */
export function validateAssetValuationEntry(input = {}) {
  const rawValue = String(input.value ?? "").trim();
  if (!rawValue) return { valid: true, field: null, message: "" };

  const amount = Number(rawValue);
  if (!Number.isFinite(amount) || amount < 0) {
    return { valid: false, field: "awb-value", message: "Укажите корректную неотрицательную сумму. Значение не сохранено." };
  }

  for (const [key, message, field] of REQUIRED_VALUATION_FIELDS) {
    const value = typeof input[key] === "string" ? input[key].trim() : "";
    if (!value || ((key === "valuationDate" || key === "asOfDate") && !isCalendarDate(value))) {
      return { valid: false, field, message };
    }
  }

  if (input.valuationDate > input.asOfDate) {
    return {
      valid: false,
      field: "awb-valuation-date",
      message: "Дата оценки не может быть позже даты актуальности оценочного значения.",
    };
  }

  const currency = String(input.currency ?? "").trim();
  if (!currency || currency === "Не определена") {
    return {
      valid: false,
      field: "awb-currency",
      message: "Для оценочной суммы необходимо указать определённую валюту.",
    };
  }

  if (!VALUATION_EVIDENCE_READY_STATUSES.has(input.status)) {
    return {
      valid: false,
      field: "awb-status",
      message: "Нельзя сохранять оценочную сумму, пока документы не получены или запись не подтверждена ответственным. Значение не сохранено.",
    };
  }

  return { valid: true, field: null, message: "" };
}


/** Never present a legacy amount as verified unless it passes the current evidence gate. */
export function getAssetValuationDisplay(input = {}) {
  const rawValue = String(input.value ?? "").trim();
  if (!rawValue) return { hasValue: false, verified: false, label: "Не указана" };

  const result = validateAssetValuationEntry({
    ...input,
    asOfDate: input.asOfDate ?? input.date,
  });
  if (!result.valid) {
    return { hasValue: true, verified: false, label: "Не подтверждена — требует проверки" };
  }

  const currency = String(input.currency ?? "").trim();
  const formatted = Number(rawValue).toLocaleString("ru-RU");
  return { hasValue: true, verified: true, label: [formatted, currency].filter(Boolean).join(" ") };
}

/** Keep unverified legacy amounts visible only in an explicitly flagged export column. */
export function getAssetValuationExportFields(input = {}) {
  const rawValue = String(input.value ?? "").trim();
  const display = getAssetValuationDisplay(input);
  const hasValue = rawValue !== "";
  return {
    value: display.verified ? rawValue : "",
    unverifiedLegacyValue: hasValue && !display.verified ? rawValue : "",
    valuationValidation: !hasValue
      ? "Оценка не указана"
      : display.verified
        ? "Поля прошли проверку прототипа"
        : "Требует проверки",
  };
}
