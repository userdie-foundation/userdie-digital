// Governance metadata for ARBOR knowledge domains.
// This is a policy blueprint, not an inventory of connected or approved sources.
const requiredMetadata = [
  "title", "publisher", "canonicalUrl", "sourceType", "publishedAt",
  "checkedAt", "licenseOrBasis", "accessClass", "reviewedBy", "reviewDueAt"
];

const baseControls = {
  requireProvenance: true,
  requireLicenseOrLegalBasis: true,
  requireHumanApproval: true,
  excludeStaleSources: true,
  excludeUnclassifiedDocuments: true,
  allowPersonalDataByDefault: false,
  allowAutomatedPublication: false
};

const domains = [
  { id:"ARBOR-KB-HUM-001", key:"humanity", district:"HUMANITY", name:"Социальные программы и гуманитарная помощь", status:"policy_blueprint", connectedSourceCount:0, permittedSourceClasses:["Опубликованные положения программ","Официальные справочные материалы","Утверждённые публичные инструкции"], prohibitedSourceClasses:["Неавторизованные обращения","Персональные дела заявителей","Непроверенные списки получателей"], accessClass:"public_or_explicitly_authorized", requiredMetadata, controls:baseControls },
  { id:"ARBOR-KB-AST-001", key:"assets", district:"ASSETS", name:"Документы и методики по активам", status:"policy_blueprint", connectedSourceCount:0, permittedSourceClasses:["Утверждённые методики","Открытые нормативные материалы","Экспертные документы с разрешённым доступом"], prohibitedSourceClasses:["Закрытые документы без полномочий","Непроверенные оценки","Персональные и коммерческие сведения без основания"], accessClass:"public_or_role_authorized", requiredMetadata, controls:baseControls },
  { id:"ARBOR-KB-RES-001", key:"research", district:"RESEARCH", name:"Научные и аналитические материалы", status:"policy_blueprint", connectedSourceCount:0, permittedSourceClasses:["Научные публикации с подтверждённым доступом","Открытые наборы данных","Публичные исследовательские отчёты"], prohibitedSourceClasses:["Материалы с неясным происхождением","Нарушающие лицензию копии","Непроверенные утверждения"], accessClass:"public_or_licensed", requiredMetadata, controls:baseControls },
  { id:"ARBOR-KB-PAR-001", key:"partners", district:"PARTNERS", name:"Сведения о партнёрах и организациях", status:"policy_blueprint", connectedSourceCount:0, permittedSourceClasses:["Официальные сайты организаций","Открытые реестры","Опубликованные отчёты и подтверждённые документы"], prohibitedSourceClasses:["Закрытая переписка без разрешения","Неподтверждённые сведения о контрагентах","Персональные данные без основания"], accessClass:"public_or_explicitly_authorized", requiredMetadata, controls:baseControls },
  { id:"ARBOR-KB-EDU-001", key:"education", district:"EDUCATION", name:"Образовательные материалы", status:"policy_blueprint", connectedSourceCount:0, permittedSourceClasses:["Открытые учебные ресурсы","Утверждённые учебные программы","Лицензированные образовательные материалы"], prohibitedSourceClasses:["Материалы с неподтверждёнными правами","Закрытые учебные записи","Неутверждённые результаты аттестации"], accessClass:"public_or_licensed", requiredMetadata, controls:baseControls },
  { id:"ARBOR-KB-CRE-001", key:"creative", district:"CREATIVE", name:"Редакционные и медиаматериалы", status:"policy_blueprint", connectedSourceCount:0, permittedSourceClasses:["Утверждённые бренд-материалы","Контент с подтверждёнными правами","Материалы, предоставленные автором"], prohibitedSourceClasses:["Контент с неясными правами","Неодобренные публикации","Конфиденциальные материалы без разрешения"], accessClass:"public_or_explicitly_authorized", requiredMetadata, controls:baseControls }
];

function copyDomain(domain) {
  return { ...domain, permittedSourceClasses:[...domain.permittedSourceClasses], prohibitedSourceClasses:[...domain.prohibitedSourceClasses], requiredMetadata:[...domain.requiredMetadata], controls:{...domain.controls} };
}

export function listArborKnowledgeDomains() {
  return domains.map(copyDomain);
}

export function getArborKnowledgeDomain(key) {
  const domain = domains.find((item) => item.key === key);
  return domain ? copyDomain(domain) : null;
}
