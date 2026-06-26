const SAMPLE_DATA = [
  { name: 'Ana García', id: 'STU-001', attendance: 94, gpa: 8.4, failedSubjects: 0, assignments: 96, studyHours: 10, participation: 'high', motivation: 'high', incidents: 0, target: 'Graduate' },
  { name: 'Luis Martín', id: 'STU-002', attendance: 71, gpa: 5.7, failedSubjects: 2, assignments: 64, studyHours: 4, participation: 'medium', motivation: 'medium', incidents: 1, target: 'Enrolled' },
  { name: 'Marta López', id: 'STU-003', attendance: 52, gpa: 3.8, failedSubjects: 5, assignments: 42, studyHours: 2, participation: 'low', motivation: 'low', incidents: 3, target: 'Dropout' },
  { name: 'Carlos Ruiz', id: 'STU-004', attendance: 86, gpa: 7.1, failedSubjects: 1, assignments: 82, studyHours: 7, participation: 'medium', motivation: 'high', incidents: 0, target: 'Graduate' },
  { name: 'Sara Molina', id: 'STU-005', attendance: 64, gpa: 4.9, failedSubjects: 3, assignments: 58, studyHours: 3, participation: 'low', motivation: 'medium', incidents: 2, target: 'Enrolled' },
  { name: 'Iván Torres', id: 'STU-006', attendance: 47, gpa: 3.1, failedSubjects: 6, assignments: 35, studyHours: 1, participation: 'low', motivation: 'low', incidents: 4, target: 'Dropout' }
];

let history = [];
let sortState = { key: 'date', direction: 'desc' };
let selectedStudent = null;

const $ = (id) => document.getElementById(id);
const today = () => new Date().toLocaleDateString('es-ES');

window.addEventListener('DOMContentLoaded', () => {
  $('menuToggle').addEventListener('click', () => $('navMenu').classList.toggle('open'));
  $('assessmentForm').addEventListener('submit', handleAddStudent);
  $('analyzeExistingBtn').addEventListener('click', handleAnalyzeExisting);
  $('csvFile').addEventListener('change', handleCsvUpload);
  $('loadSampleBtn').addEventListener('click', loadEmbeddedDataset);
  $('exportBtn').addEventListener('click', exportFilteredCsv);
  $('searchInput').addEventListener('input', renderHistory);
  $('riskFilter').addEventListener('change', renderHistory);
  $('historyBody').addEventListener('click', handleHistoryClick);
  $('historyBody').addEventListener('keydown', handleHistoryKeydown);
  $('chatbotSend').addEventListener('click', handleChatbotQuestion);
  $('chatbotInput').addEventListener('keydown', event => {
    if (event.key === 'Enter') handleChatbotQuestion();
  });
  document.querySelectorAll('#historyTable th').forEach(th => th.addEventListener('click', () => sortBy(th.dataset.sort)));
  loadEmbeddedDataset();
});

function handleAnalyzeExisting() {
  $('formError').textContent = '';
  const name = $('studentName').value.trim().toLowerCase();
  const id = $('studentId').value.trim().toLowerCase();

  if (!name && !id) {
    $('formError').textContent = 'Introduce el nombre o el ID de un estudiante existente en el dataset, o selecciónalo desde el historial.';
    return;
  }

  const record = findExistingStudent(name, id);
  if (!record) {
    $('formError').textContent = 'No se ha encontrado ese estudiante en el dataset. Usa "Añadir estudiante al dataset" si quieres crear uno nuevo.';
    return;
  }

  selectStudent(record, true);
}

function handleAddStudent(event) {
  event.preventDefault();
  const form = event.currentTarget;
  if (!form.checkValidity()) {
    $('formError').textContent = 'Revisa todos los campos. Hay valores obligatorios o fuera de rango.';
    form.reportValidity();
    return;
  }
  $('formError').textContent = '';
  const student = getFormStudent();
  const duplicate = history.some(r => r.id.toLowerCase() === student.id.toLowerCase());
  if (duplicate) {
    $('formError').textContent = 'Ya existe un estudiante con ese ID. Para analizarlo, usa el botón "Analizar estudiante del dataset".';
    return;
  }

  const prediction = calculateRisk(student);
  const record = { ...student, ...prediction, uid: createUid('manual'), date: today(), target: 'Manual' };
  history.unshift(record);
  selectStudent(record, true);
  updateStats();
  renderHistory();
  drawCharts();
}

function getFormStudent() {
  return {
    name: $('studentName').value.trim(),
    id: $('studentId').value.trim(),
    attendance: number('attendance'),
    gpa: number('gpa'),
    failedSubjects: number('failedSubjects'),
    assignments: number('assignments'),
    studyHours: number('studyHours'),
    participation: $('participation').value,
    motivation: $('motivation').value,
    incidents: number('incidents')
  };
}

function findExistingStudent(name, id) {
  if (id) {
    const exactId = history.find(r => r.id.toLowerCase() === id);
    if (exactId) return exactId;
  }
  if (name) {
    const exactName = history.find(r => r.name.toLowerCase() === name);
    if (exactName) return exactName;
    return history.find(r => r.name.toLowerCase().includes(name));
  }
  return null;
}

function calculateRisk(s) {
  const factors = [];
  const add = (label, value) => { if (value > 0) factors.push({ label, value: Math.round(value) }); };
  add('Baja asistencia', s.attendance < 60 ? 28 : s.attendance < 75 ? 18 : s.attendance < 85 ? 8 : 0);
  add('Nota media baja', s.gpa < 4 ? 26 : s.gpa < 5.5 ? 18 : s.gpa < 6.5 ? 8 : 0);
  add('Asignaturas suspensas', Math.min(24, s.failedSubjects * 5));
  add('Baja entrega de tareas', s.assignments < 50 ? 18 : s.assignments < 70 ? 10 : 0);
  add('Pocas horas de estudio', s.studyHours < 3 ? 14 : s.studyHours < 6 ? 7 : 0);
  add('Baja participación', s.participation === 'low' ? 12 : s.participation === 'medium' ? 5 : 0);
  add('Baja motivación', s.motivation === 'low' ? 14 : s.motivation === 'medium' ? 6 : 0);
  add('Incidentes disciplinarios', Math.min(12, s.incidents * 3));

  const protective = (s.attendance >= 90 ? 8 : 0) + (s.gpa >= 8 ? 10 : 0) + (s.assignments >= 90 ? 7 : 0) + (s.studyHours >= 10 ? 5 : 0);
  const score = clamp(factors.reduce((sum, f) => sum + f.value, 0) - protective, 0, 100);
  const level = score < 40 ? 'Bajo' : score < 70 ? 'Medio' : 'Alto';
  return { score, level, factors: factors.sort((a, b) => b.value - a.value).slice(0, 6) };
}

function updateResults(prediction, record = null) {
  const card = $('riskCard');
  const alert = $('riskAlert');
  card.className = 'result-card panel ' + levelClass(prediction.level);
  alert.className = 'alert-box panel ' + levelClass(prediction.level);
  $('riskPercentage').textContent = prediction.score + '%';
  $('riskCategory').textContent = 'Riesgo ' + prediction.level.toLowerCase();
  $('riskProgress').style.width = prediction.score + '%';
  $('riskProgress').style.background = riskColor(prediction.level);
  alert.textContent = alertText(prediction.level);
  renderFactors(prediction.factors);
  updateChatbotContext(record || selectedStudent);
}

function renderFactors(factors) {
  if (!factors.length) {
    $('factorPanel').innerHTML = '<p class="muted">No se han detectado factores críticos. El estudiante mantiene indicadores positivos.</p>';
    return;
  }
  $('factorPanel').innerHTML = factors.map(f => `
    <div class="factor">
      <div class="factor-top"><span>+${f.value}% ${escapeHtml(f.label)}</span><span>${f.value}%</span></div>
      <div class="factor-bar"><div style="width:${Math.min(f.value * 3, 100)}%"></div></div>
    </div>
  `).join('');
}

function loadDataset(rows, message) {
  history = rows.map((row, index) => normalizeRecord(row, index)).filter(Boolean);
  selectedStudent = null;
  $('fileName').textContent = message || 'Dataset cargado';
  updateStats();
  renderHistory();
  drawCharts();
  updateChatbotContext(null);
}

async function loadEmbeddedDataset() {
  try {
    const response = await fetch('data.csv', { cache: 'no-store' });
    if (!response.ok) throw new Error('No se pudo cargar data.csv');
    const rows = parseCSV(await response.text());
    if (!rows.length) throw new Error('CSV vacío');
    loadDataset(rows, 'data.csv integrado cargado');
  } catch (error) {
    loadDataset(SAMPLE_DATA, 'Datos de ejemplo cargados. Abre el proyecto con servidor local para cargar data.csv.');
  }
}

function normalizeRecord(row, index) {
  const target = getValue(row, ['Target', 'target', 'Resultado']);
  const mappedLevel = target ? mapTargetToLevel(target) : null;
  const attendance = numericOrEstimate(getValue(row, ['Attendance', 'attendance', 'Asistencia']), row, 'attendance');
  const gpa = numericOrEstimate(getValue(row, ['GPA', 'gpa', 'Nota media', 'Curricular units 2nd sem (grade)', 'Curricular units 1st sem (grade)']), row, 'gpa');
  const failedSubjects = numericOrEstimate(getValue(row, ['Failed Subjects', 'failedSubjects', 'Asignaturas suspensas']), row, 'failed');
  const assignments = numericOrEstimate(getValue(row, ['Assignment Completion Rate', 'assignments', 'Entrega de tareas']), row, 'assignments');
  const studyHours = numericOrEstimate(getValue(row, ['Weekly Study Hours', 'studyHours', 'Horas de estudio']), row, 'study');
  const age = Number(getValue(row, ['Age at enrollment', 'Age', 'Edad'])) || '';
  const base = {
    name: getValue(row, ['Student Name', 'name', 'Nombre']) || `Estudiante ${index + 1}`,
    id: getValue(row, ['Student ID', 'id', 'ID']) || `UCI-${String(index + 1).padStart(4, '0')}`,
    age,
    academicYear: getValue(row, ['Academic Year', 'academicYear', 'Año académico']) || 'Dataset UCI',
    attendance, gpa, failedSubjects, assignments, studyHours,
    participation: getValue(row, ['Classroom Participation', 'participation']) || inferLevelText(row, 'participation'),
    motivation: getValue(row, ['Motivation Level', 'motivation']) || inferLevelText(row, 'motivation'),
    incidents: Number(getValue(row, ['Disciplinary Incidents', 'incidents'])) || (Number(getValue(row, ['Debtor'])) ? 1 : 0)
  };
  const prediction = calculateRisk(base);
  const level = mappedLevel || prediction.level;
  const score = mappedLevel ? targetScore(level, prediction.score) : prediction.score;
  return { ...base, score, level, factors: prediction.factors, uid: createUid('dataset', index), date: today(), target: target || '' };
}

function handleCsvUpload(event) {
  const file = event.target.files[0];
  if (!file) return;
  $('fileName').textContent = file.name;
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const rows = parseCSV(e.target.result);
      if (!rows.length) throw new Error('CSV vacío');
      loadDataset(rows, file.name);
    } catch (error) {
      alert('No se pudo leer el CSV. Comprueba el formato del archivo.');
    }
  };
  reader.readAsText(file);
}

function parseCSV(text) {
  const delimiter = detectDelimiter(text);
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(line => line.trim() !== '');
  if (lines.length < 2) return [];
  const headers = splitCSVLine(lines[0], delimiter).map(h => h.trim());
  return lines.slice(1).map(line => {
    const values = splitCSVLine(line, delimiter);
    return headers.reduce((obj, h, i) => { obj[h] = (values[i] || '').trim(); return obj; }, {});
  });
}

function splitCSVLine(line, delimiter) {
  const values = [];
  let current = '', inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"' && line[i + 1] === '"') { current += '"'; i++; }
    else if (char === '"') inQuotes = !inQuotes;
    else if (char === delimiter && !inQuotes) { values.push(current); current = ''; }
    else current += char;
  }
  values.push(current);
  return values;
}

function detectDelimiter(text) {
  const first = text.split(/\r?\n/)[0] || '';
  return (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : ',';
}

function updateStats() {
  const total = history.length;
  const low = history.filter(r => r.level === 'Bajo').length;
  const medium = history.filter(r => r.level === 'Medio').length;
  const high = history.filter(r => r.level === 'Alto').length;
  const avgAttendance = total ? avg(history.map(r => r.attendance)) : 0;
  const avgGpa = total ? avg(history.map(r => r.gpa)) : 0;
  $('totalStudents').textContent = total;
  $('lowStudents').textContent = low;
  $('mediumStudents').textContent = medium;
  $('highStudents').textContent = high;
  $('avgAttendance').textContent = Math.round(avgAttendance) + '%';
  $('avgGpa').textContent = avgGpa.toFixed(1);
  $('datasetRecords').textContent = total;
  $('datasetHigh').textContent = high;
  $('datasetMedium').textContent = medium;
  $('datasetLow').textContent = low;
  $('donutHighPct').textContent = percent(high, total);
  $('donutMediumPct').textContent = percent(medium, total);
  $('donutLowPct').textContent = percent(low, total);
  drawSummaryDonut(low, medium, high);
}

function renderHistory() {
  const rows = getFilteredRows();
  $('historyBody').innerHTML = rows.map(r => `
    <tr data-uid="${escapeHtml(r.uid)}" tabindex="0" class="${selectedStudent && selectedStudent.uid === r.uid ? 'selected-row' : ''}">
      <td>${escapeHtml(r.name)}</td>
      <td>${escapeHtml(r.id)}</td>
      <td>${Math.round(r.attendance)}%</td>
      <td>${Number(r.gpa).toFixed(1)}</td>
      <td>${r.score}%</td>
      <td><span class="badge ${levelClass(r.level)}">${r.level}</span></td>
      <td>${r.date}</td>
    </tr>
  `).join('') || '<tr><td colspan="7">No hay registros disponibles.</td></tr>';
}

function handleHistoryClick(event) {
  const row = event.target.closest('tr[data-uid]');
  if (!row) return;
  const record = history.find(r => r.uid === row.dataset.uid);
  if (record) selectStudent(record, true);
}

function handleHistoryKeydown(event) {
  if (event.key !== 'Enter') return;
  const row = event.target.closest('tr[data-uid]');
  if (!row) return;
  const record = history.find(r => r.uid === row.dataset.uid);
  if (record) selectStudent(record, true);
}

function selectStudent(record, scrollToResults = false) {
  selectedStudent = record;
  populateForm(record);
  updateResults({ score: record.score, level: record.level, factors: record.factors || [] }, record);
  renderHistory();
  if (scrollToResults) document.querySelector('#results').scrollIntoView({ behavior: 'smooth' });
}

function populateForm(record) {
  $('studentName').value = record.name || '';
  $('studentId').value = record.id || '';
  $('age').value = record.age || '';
  $('academicYear').value = record.academicYear || '';
  $('attendance').value = Math.round(record.attendance || 0);
  $('gpa').value = Number(record.gpa || 0).toFixed(1);
  $('failedSubjects').value = record.failedSubjects || 0;
  $('assignments').value = Math.round(record.assignments || 0);
  $('studyHours').value = record.studyHours || 0;
  $('participation').value = record.participation || '';
  $('motivation').value = record.motivation || '';
  $('incidents').value = record.incidents || 0;
}

function getFilteredRows() {
  const query = $('searchInput').value.toLowerCase().trim();
  const filter = $('riskFilter').value;
  return [...history]
    .filter(r => filter === 'all' || r.level === filter)
    .filter(r => !query || r.name.toLowerCase().includes(query) || r.id.toLowerCase().includes(query))
    .sort((a, b) => compareRows(a, b));
}

function sortBy(key) {
  sortState.direction = sortState.key === key && sortState.direction === 'asc' ? 'desc' : 'asc';
  sortState.key = key;
  renderHistory();
}

function compareRows(a, b) {
  const key = sortState.key;
  let va = a[key], vb = b[key];
  if (typeof va === 'string') { va = va.toLowerCase(); vb = String(vb).toLowerCase(); }
  if (va < vb) return sortState.direction === 'asc' ? -1 : 1;
  if (va > vb) return sortState.direction === 'asc' ? 1 : -1;
  return 0;
}

function drawCharts() {
  drawRiskChart();
  drawIndicatorChart();
  const low = history.filter(r => r.level === 'Bajo').length;
  const medium = history.filter(r => r.level === 'Medio').length;
  const high = history.filter(r => r.level === 'Alto').length;
  drawSummaryDonut(low, medium, high);
}

function drawSummaryDonut(low, medium, high) {
  const canvas = $('summaryDonut');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  clearCanvas(ctx, canvas);
  const values = [high, medium, low];
  const labels = ['Alto', 'Medio', 'Bajo'];
  const colors = ['#EF4444', '#F59E0B', '#22C55E'];
  const total = values.reduce((sum, value) => sum + value, 0);
  const cx = canvas.width / 2;
  const cy = canvas.height / 2;
  const radius = 96;
  const inner = 54;
  let start = -Math.PI / 2;

  if (!total) {
    ctx.fillStyle = '#64748B';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Sin datos', cx, cy);
    return;
  }

  values.forEach((value, index) => {
    const angle = (value / total) * Math.PI * 2;
    const end = start + angle;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, radius, start, end);
    ctx.closePath();
    ctx.fillStyle = colors[index];
    ctx.fill();

    if (value > 0) {
      const mid = start + angle / 2;
      const labelRadius = 76;
      const x = cx + Math.cos(mid) * labelRadius;
      const y = cy + Math.sin(mid) * labelRadius;
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(Math.round((value / total) * 100) + '%', x, y);
    }
    start = end;
  });

  ctx.beginPath();
  ctx.arc(cx, cy, inner, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 16px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Riesgo', cx, cy - 6);
  ctx.fillStyle = '#64748B';
  ctx.font = '12px sans-serif';
  ctx.fillText(`${labels[0]} · ${labels[1]} · ${labels[2]}`, cx, cy + 14);
}

function drawRiskChart() {
  const canvas = $('riskChart'), ctx = canvas.getContext('2d');
  const counts = [history.filter(r => r.level === 'Bajo').length, history.filter(r => r.level === 'Medio').length, history.filter(r => r.level === 'Alto').length];
  const labels = ['Bajo', 'Medio', 'Alto'];
  const colors = ['#22C55E', '#F59E0B', '#EF4444'];
  clearCanvas(ctx, canvas);
  const max = Math.max(...counts, 1);
  labels.forEach((label, i) => {
    const width = (counts[i] / max) * 290;
    const y = 55 + i * 58;
    ctx.fillStyle = '#334155'; ctx.font = '14px sans-serif'; ctx.fillText(label, 20, y + 18);
    ctx.fillStyle = '#E2E8F0'; roundRect(ctx, 95, y, 310, 24, 12, true);
    ctx.fillStyle = colors[i]; roundRect(ctx, 95, y, width, 24, 12, true);
    ctx.fillStyle = '#0F172A'; ctx.font = 'bold 14px sans-serif'; ctx.fillText(counts[i], 420, y + 18);
  });
}

function drawIndicatorChart() {
  const canvas = $('indicatorChart'), ctx = canvas.getContext('2d');
  clearCanvas(ctx, canvas);
  const indicators = [
    ['Asistencia', avg(history.map(r => r.attendance)) || 0, 100],
    ['GPA', (avg(history.map(r => r.gpa)) || 0) * 10, 100],
    ['Tareas', avg(history.map(r => r.assignments)) || 0, 100],
    ['Estudio', Math.min((avg(history.map(r => r.studyHours)) || 0) * 8, 100), 100]
  ];
  indicators.forEach((item, i) => {
    const y = 45 + i * 48, width = (item[1] / item[2]) * 300;
    ctx.fillStyle = '#334155'; ctx.font = '14px sans-serif'; ctx.fillText(item[0], 20, y + 17);
    ctx.fillStyle = '#E2E8F0'; roundRect(ctx, 110, y, 300, 22, 11, true);
    ctx.fillStyle = '#2563EB'; roundRect(ctx, 110, y, width, 22, 11, true);
    ctx.fillStyle = '#0F172A'; ctx.font = 'bold 13px sans-serif'; ctx.fillText(Math.round(item[1]) + '%', 420, y + 17);
  });
}

function exportFilteredCsv() {
  const rows = getFilteredRows();
  const header = ['Nombre', 'ID', 'Asistencia', 'GPA', 'Riesgo', 'Nivel', 'Fecha'];
  const body = rows.map(r => [r.name, r.id, Math.round(r.attendance), Number(r.gpa).toFixed(1), r.score, r.level, r.date]);
  const csv = [header, ...body].map(row => row.map(value => `"${String(value).replaceAll('"', '""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'vigia_resultados_filtrados.csv'; a.click();
  URL.revokeObjectURL(url);
}

function handleChatbotQuestion() {
  const input = $('chatbotInput');
  const question = input.value.trim();
  if (!question) return;
  appendChatMessage(question, 'user-message');
  appendChatMessage(generateChatbotAnswer(question), 'bot-message');
  input.value = '';
}

function appendChatMessage(text, className) {
  const message = document.createElement('div');
  message.className = className;
  message.textContent = text;
  $('chatbotMessages').appendChild(message);
  $('chatbotMessages').scrollTop = $('chatbotMessages').scrollHeight;
}

function updateChatbotContext(record) {
  $('chatbotContext').textContent = record ? `${record.name} · Riesgo ${record.level.toLowerCase()}` : 'Sin estudiante seleccionado';
}

function generateChatbotAnswer(question) {
  if (!selectedStudent) {
    return 'Selecciona primero un estudiante del historial o analízalo desde el formulario. Así podré darte recomendaciones concretas según su nivel de riesgo y sus indicadores.';
  }

  const q = question.toLowerCase();
  const s = selectedStudent;
  const profile = buildStudentProfile(s);
  const priorities = getPersonalPriorities(s);
  const focus = detectQuestionFocus(q, priorities);
  const chosen = focus.length ? focus : priorities.slice(0, 3);
  const actions = chosen.flatMap(item => personalizedActions(item, s)).slice(0, 5);
  const strengths = getStrengths(s);

  return [
    `Para ${s.name}, la lectura personalizada es: riesgo ${s.score}% (${s.level.toLowerCase()}). ${profile}`,
    chosen.length ? `Prioridades detectadas: ${chosen.map(item => item.label).join(', ')}.` : 'No hay indicadores críticos claros; conviene mantener seguimiento preventivo.',
    actions.length ? `Actuaciones concretas: ${actions.join(' ')}` : 'Actuación sugerida: mantener revisión mensual de asistencia, rendimiento y entregas.',
    strengths.length ? `Puntos de apoyo: ${strengths.join(', ')}.` : 'Punto de apoyo: definir un objetivo semanal fácil de medir para iniciar el seguimiento.'
  ].join(' ');
}

function buildStudentProfile(s) {
  return `Asistencia ${Math.round(s.attendance)}%, nota media ${Number(s.gpa).toFixed(1)}/10, tareas ${Math.round(s.assignments)}%, ${s.failedSubjects} asignaturas suspensas, ${s.studyHours} h/semana de estudio, participación ${labelLevel(s.participation)}, motivación ${labelLevel(s.motivation)} e incidencias ${s.incidents}.`;
}

function getPersonalPriorities(s) {
  const priorities = [
    { key: 'attendance', label: `asistencia (${Math.round(s.attendance)}%)`, severity: s.attendance < 60 ? 5 : s.attendance < 75 ? 4 : s.attendance < 85 ? 2 : 0 },
    { key: 'gpa', label: `rendimiento académico (${Number(s.gpa).toFixed(1)}/10)`, severity: s.gpa < 4 ? 5 : s.gpa < 5.5 ? 4 : s.gpa < 6.5 ? 2 : 0 },
    { key: 'failedSubjects', label: `asignaturas suspensas (${s.failedSubjects})`, severity: s.failedSubjects >= 5 ? 5 : s.failedSubjects >= 3 ? 4 : s.failedSubjects > 0 ? 2 : 0 },
    { key: 'assignments', label: `entrega de tareas (${Math.round(s.assignments)}%)`, severity: s.assignments < 50 ? 5 : s.assignments < 70 ? 3 : s.assignments < 85 ? 1 : 0 },
    { key: 'studyHours', label: `horas de estudio (${s.studyHours} h/semana)`, severity: s.studyHours < 3 ? 4 : s.studyHours < 6 ? 3 : s.studyHours < 8 ? 1 : 0 },
    { key: 'participation', label: `participación (${labelLevel(s.participation)})`, severity: s.participation === 'low' ? 4 : s.participation === 'medium' ? 2 : 0 },
    { key: 'motivation', label: `motivación (${labelLevel(s.motivation)})`, severity: s.motivation === 'low' ? 4 : s.motivation === 'medium' ? 2 : 0 },
    { key: 'incidents', label: `incidencias (${s.incidents})`, severity: s.incidents >= 4 ? 4 : s.incidents > 0 ? 2 : 0 }
  ];
  return priorities.filter(item => item.severity > 0).sort((a, b) => b.severity - a.severity);
}

function detectQuestionFocus(question, priorities) {
  const map = [
    { key: 'attendance', words: ['asistencia', 'falta', 'faltas', 'absentismo'] },
    { key: 'gpa', words: ['nota', 'gpa', 'rendimiento', 'calificación', 'calificaciones'] },
    { key: 'failedSubjects', words: ['suspensa', 'suspensas', 'asignatura', 'asignaturas', 'recuperación'] },
    { key: 'assignments', words: ['tarea', 'tareas', 'entrega', 'entregas', 'trabajo'] },
    { key: 'studyHours', words: ['estudio', 'horas', 'rutina', 'planificar'] },
    { key: 'participation', words: ['participación', 'clase', 'aula', 'intervenir'] },
    { key: 'motivation', words: ['motivación', 'motivado', 'ánimo', 'interés'] },
    { key: 'incidents', words: ['incidencia', 'incidencias', 'conducta', 'disciplina'] }
  ];
  const requestedKeys = map.filter(item => item.words.some(word => question.includes(word))).map(item => item.key);
  if (!requestedKeys.length) return [];
  const byPriority = priorities.filter(item => requestedKeys.includes(item.key));
  return byPriority.length ? byPriority : requestedKeys.map(key => ({ key, label: readableKey(key), severity: 1 }));
}

function personalizedActions(priority, s) {
  const actions = {
    attendance: [
      `Como su asistencia está en ${Math.round(s.attendance)}%, fija un objetivo inicial de +5 puntos en cuatro semanas y registra faltas cada viernes.`,
      'Si acumula dos ausencias seguidas, activa contacto tutorial breve para identificar causa concreta.'
    ],
    gpa: [
      `Con una nota media de ${Number(s.gpa).toFixed(1)}/10, prioriza dos contenidos básicos por asignatura antes de ampliar temario.`,
      'Propón una recuperación semanal corta con una evidencia medible: ejercicio entregado, prueba breve o corrección guiada.'
    ],
    failedSubjects: [
      `Tiene ${s.failedSubjects} asignaturas suspensas; ordena la recuperación por impacto y dificultad, no todas a la vez.`,
      'Divide cada materia pendiente en una tarea mínima semanal y revisa cumplimiento con tutoría.'
    ],
    assignments: [
      `Su entrega de tareas es ${Math.round(s.assignments)}%; usa una lista de pendientes con máximo tres tareas prioritarias por semana.`,
      'Da feedback rápido sobre la primera entrega para aumentar continuidad.'
    ],
    studyHours: [
      `Actualmente declara ${s.studyHours} h/semana de estudio; acuerda bloques realistas de 25 minutos y sube una hora semanal si cumple dos semanas.`,
      'Revisa el horario de estudio con una plantilla simple de lunes a viernes.'
    ],
    participation: [
      `Su participación es ${labelLevel(s.participation)}; acuerda una intervención mínima por clase o una pregunta preparada antes de la sesión.`,
      'Refuerza públicamente solo el avance, no la comparación con otros compañeros.'
    ],
    motivation: [
      `La motivación figura como ${labelLevel(s.motivation)}; conecta una tarea semanal con un objetivo personal o profesional del alumno.`,
      'Utiliza metas cortas y visibles para que pueda notar progreso en menos de dos semanas.'
    ],
    incidents: [
      `Registra ${s.incidents} incidencias; concreta una norma prioritaria y una consecuencia educativa conocida de antemano.`,
      'Coordina seguimiento con tutoría si las incidencias se repiten en la misma franja o asignatura.'
    ]
  };
  return actions[priority.key] || [`Trabaja ${priority.label} con un objetivo semanal medible y revisión quincenal.`];
}

function getStrengths(s) {
  const strengths = [];
  if (s.attendance >= 85) strengths.push(`asistencia aceptable (${Math.round(s.attendance)}%)`);
  if (s.gpa >= 6.5) strengths.push(`base académica aprovechable (${Number(s.gpa).toFixed(1)}/10)`);
  if (s.assignments >= 85) strengths.push(`buen cumplimiento de tareas (${Math.round(s.assignments)}%)`);
  if (s.studyHours >= 8) strengths.push(`rutina de estudio suficiente (${s.studyHours} h/semana)`);
  if (s.participation === 'high') strengths.push('participación alta');
  if (s.motivation === 'high') strengths.push('motivación alta');
  if (s.incidents === 0) strengths.push('sin incidencias disciplinarias');
  return strengths.slice(0, 3);
}

function labelLevel(value) {
  if (value === 'low') return 'baja';
  if (value === 'medium') return 'media';
  if (value === 'high') return 'alta';
  return 'no indicada';
}

function readableKey(key) {
  const labels = {
    attendance: 'asistencia',
    gpa: 'rendimiento académico',
    failedSubjects: 'asignaturas suspensas',
    assignments: 'entrega de tareas',
    studyHours: 'horas de estudio',
    participation: 'participación',
    motivation: 'motivación',
    incidents: 'incidencias'
  };
  return labels[key] || key;
}

function getValue(row, keys) {
  const normalized = Object.keys(row).reduce((acc, key) => { acc[key.trim().toLowerCase()] = row[key]; return acc; }, {});
  for (const key of keys) {
    const value = normalized[key.trim().toLowerCase()];
    if (value !== undefined && value !== '') return value;
  }
  return '';
}

function numericOrEstimate(value, row, type) {
  const n = Number(String(value).replace(',', '.'));
  if (!Number.isNaN(n) && value !== '') {
    if (type === 'gpa' && n > 10) return clamp(n / 2, 0, 10);
    return n;
  }
  const approved1 = Number(getValue(row, ['Curricular units 1st sem (approved)'])) || 0;
  const approved2 = Number(getValue(row, ['Curricular units 2nd sem (approved)'])) || 0;
  const enrolled1 = Number(getValue(row, ['Curricular units 1st sem (enrolled)'])) || 0;
  const enrolled2 = Number(getValue(row, ['Curricular units 2nd sem (enrolled)'])) || 0;
  const grade1 = Number(getValue(row, ['Curricular units 1st sem (grade)'])) || 0;
  const grade2 = Number(getValue(row, ['Curricular units 2nd sem (grade)'])) || 0;
  const target = mapTargetToLevel(getValue(row, ['Target']));
  if (type === 'attendance') return target === 'Alto' ? 58 : target === 'Medio' ? 74 : 90;
  if (type === 'gpa') return clamp(((grade1 + grade2) / (grade1 && grade2 ? 2 : 1)) / 2, 0, 10) || (target === 'Alto' ? 4 : target === 'Medio' ? 5.8 : 7.5);
  if (type === 'failed') return Math.max(0, (enrolled1 + enrolled2) - (approved1 + approved2));
  if (type === 'assignments') return enrolled1 + enrolled2 ? clamp(((approved1 + approved2) / (enrolled1 + enrolled2)) * 100, 0, 100) : (target === 'Alto' ? 45 : target === 'Medio' ? 68 : 86);
  if (type === 'study') return target === 'Alto' ? 2 : target === 'Medio' ? 5 : 8;
  return 0;
}

function inferLevelText(row, type) {
  const level = mapTargetToLevel(getValue(row, ['Target']));
  if (level === 'Alto') return 'low';
  if (level === 'Medio') return 'medium';
  return 'high';
}

function mapTargetToLevel(target) {
  const t = String(target || '').toLowerCase();
  if (t.includes('dropout')) return 'Alto';
  if (t.includes('enrolled')) return 'Medio';
  if (t.includes('graduate')) return 'Bajo';
  return null;
}

function targetScore(level, fallback) {
  if (level === 'Alto') return Math.max(70, fallback);
  if (level === 'Medio') return clamp(fallback || 52, 40, 69);
  return Math.min(39, fallback || 24);
}

function createUid(prefix, index = Date.now()) { return `${prefix}-${index}-${Math.random().toString(36).slice(2, 9)}`; }
function number(id) { return Number($(id).value); }
function avg(values) { const nums = values.map(Number).filter(n => !Number.isNaN(n)); return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0; }
function clamp(n, min, max) { return Math.max(min, Math.min(max, Math.round(n))); }
function percent(value, total) { return total ? Math.round((value / total) * 100) + '%' : '0%'; }
function levelClass(level) { return level === 'Alto' ? 'high' : level === 'Medio' ? 'medium' : 'low'; }
function riskColor(level) { return level === 'Alto' ? '#EF4444' : level === 'Medio' ? '#F59E0B' : '#22C55E'; }
function alertText(level) {
  if (level === 'Alto') return 'Intervención académica inmediata recomendada.';
  if (level === 'Medio') return 'El estudiante debe ser monitorizado de cerca.';
  return 'El estudiante se encuentra dentro de los niveles esperados.';
}
function clearCanvas(ctx, canvas) { ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
function roundRect(ctx, x, y, w, h, r, fill) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); if (fill) ctx.fill();
}
function escapeHtml(text) {
  return String(text).replace(/[&<>'"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c]));
}
