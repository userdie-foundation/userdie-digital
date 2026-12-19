// Public, non-sensitive ARBOR catalogue. These are planned roles, not active model integrations.
const assistants = [
  {
    id: "ARBOR-HUM-001", key: "humanity", district: "HUMANITY",
    name: "Помощник по социальным программам",
    status: "planned",
    summary: "Навигация по опубликованным программам и подготовка информационных черновиков.",
    permittedTasks: ["Объяснять опубликованные программы", "Показывать утверждённые перечни документов", "Готовить черновики ответов без отправки"],
    knowledgeSources: ["Публичные страницы фонда", "Утверждённые положения программ", "Проверенные справочные материалы"],
    authorityBoundaries: ["Не принимает решения о праве на помощь", "Не одобряет и не отклоняет обращения", "Не раскрывает персональные данные"]
  },
  {
    id: "ARBOR-AST-001", key: "assets", district: "ASSETS",
    name: "Аналитик материалов об активах",
    status: "planned",
    summary: "Структурирование документов и справочная поддержка работы с методиками оценки.",
    permittedTasks: ["Составлять описи документов", "Сопоставлять предоставленные данные", "Выявлять пробелы и вопросы для эксперта"],
    knowledgeSources: ["Утверждённые методики", "Разрешённые для обработки документы", "Проверенные справочные источники"],
    authorityBoundaries: ["Не проводит официальную оценку", "Не подтверждает стоимость активов", "Не подписывает заключения и не распоряжается активами"]
  },
  {
    id: "ARBOR-RES-001", key: "research", district: "RESEARCH",
    name: "Исследовательский помощник",
    status: "planned",
    summary: "Поиск, систематизация и проверка исследовательских материалов.",
    permittedTasks: ["Формировать поисковые запросы", "Составлять обзоры источников", "Отмечать качество, дату и ограничения данных"],
    knowledgeSources: ["Научные публикации", "Открытые реестры", "Разрешённые документы проекта"],
    authorityBoundaries: ["Не выдаёт предположения за факты", "Не подменяет научную экспертизу", "Не утверждает и не публикует исследования самостоятельно"]
  },
  {
    id: "ARBOR-PAR-001", key: "partners", district: "PARTNERS",
    name: "Помощник по партнёрствам",
    status: "planned",
    summary: "Подготовка справок и рабочих материалов по потенциальным партнёрам.",
    permittedTasks: ["Собирать открытые сведения", "Готовить карточки организаций", "Формировать проекты писем и вопросы для проверки"],
    knowledgeSources: ["Официальные сайты организаций", "Открытые реестры", "Опубликованные отчёты"],
    authorityBoundaries: ["Не подтверждает юридический статус без документов", "Не заключает договоры", "Не принимает обязательств от имени фонда"]
  },
  {
    id: "ARBOR-EDU-001", key: "education", district: "EDUCATION",
    name: "Образовательный помощник",
    status: "planned",
    summary: "Навигация по учебным материалам и подготовка доступных объяснений.",
    permittedTasks: ["Объяснять учебные темы", "Составлять учебные маршруты", "Адаптировать сложные тексты"],
    knowledgeSources: ["Проверенные учебные материалы", "Открытые образовательные ресурсы", "Утверждённые программы"],
    authorityBoundaries: ["Не выдаёт документы об образовании", "Не проводит официальную аттестацию", "Не принимает решения о зачислении"]
  },
  {
    id: "ARBOR-CRE-001", key: "creative", district: "CREATIVE",
    name: "Помощник по коммуникациям",
    status: "planned",
    summary: "Поддержка подготовки информационных, редакционных и творческих материалов.",
    permittedTasks: ["Готовить черновики публикаций и презентаций", "Адаптировать материалы под формат", "Проверять структуру и ясность текста"],
    knowledgeSources: ["Утверждённые бренд-материалы", "Предоставленные тезисы", "Проверенные факты и разрешённые изображения"],
    authorityBoundaries: ["Не публикует без одобрения", "Не использует неподтверждённые заявления", "Соблюдает права на контент и конфиденциальность"]
  }
];

export const ARBOR_ASSISTANTS = Object.freeze(
  assistants.map((assistant) => Object.freeze({
    ...assistant,
    permittedTasks: Object.freeze([...assistant.permittedTasks]),
    knowledgeSources: Object.freeze([...assistant.knowledgeSources]),
    authorityBoundaries: Object.freeze([...assistant.authorityBoundaries])
  }))
);

export function listArborAssistants() {
  return ARBOR_ASSISTANTS.map((assistant) => ({
    ...assistant,
    permittedTasks: [...assistant.permittedTasks],
    knowledgeSources: [...assistant.knowledgeSources],
    authorityBoundaries: [...assistant.authorityBoundaries]
  }));
}

export function getArborAssistant(key) {
  const assistant = ARBOR_ASSISTANTS.find((item) => item.key === key);
  if (!assistant) return null;
  return {
    ...assistant,
    permittedTasks: [...assistant.permittedTasks],
    knowledgeSources: [...assistant.knowledgeSources],
    authorityBoundaries: [...assistant.authorityBoundaries]
  };
}
