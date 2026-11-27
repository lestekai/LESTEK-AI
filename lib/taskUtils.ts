import { Task, TaskCategory, TaskRecurrenceType, getLocalDateStr } from './store';

export interface ParsedTaskDraft {
  title: string;
  date: string; // YYYY-MM-DD or 'inbox'
  scheduledTime?: string;
  durationMinutes?: number;
  category: TaskCategory;
  priority: 'low' | 'medium' | 'high';
  isRecurring: boolean;
  recurrenceType: TaskRecurrenceType;
  recurrenceWeekdays?: number[];
  recurrenceMonthDay?: number;
  recurrenceIntervalDays?: number;
  targetAmount?: number;
  unit?: string;
  xpReward: number;
  detectedHints: string[];
}

const WEEKDAY_NAMES: { pattern: RegExp; day: number; label: string }[] = [
  { pattern: /\bdomingo\b/i, day: 0, label: 'Dom' },
  { pattern: /\bsegunda(?:-feira)?\b/i, day: 1, label: 'Seg' },
  { pattern: /\bter[çc]a(?:-feira)?\b/i, day: 2, label: 'Ter' },
  { pattern: /\bquarta(?:-feira)?\b/i, day: 3, label: 'Qua' },
  { pattern: /\bquinta(?:-feira)?\b/i, day: 4, label: 'Qui' },
  { pattern: /\bsexta(?:-feira)?\b/i, day: 5, label: 'Sex' },
  { pattern: /\bs[áa]bado\b/i, day: 6, label: 'Sáb' },
];

export function parseDateStr(dateStr: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDaysToDateStr(dateStr: string, days: number): string {
  const base = parseDateStr(dateStr) || new Date();
  const next = new Date(base.getFullYear(), base.getMonth(), base.getDate() + days);
  return getLocalDateStr(next);
}

export function parseNaturalTaskInput(raw: string, fallbackDateStr: string): ParsedTaskDraft {
  let working = raw.trim();
  const detectedHints: string[] = [];

  const today = new Date();
  const todayStr = getLocalDateStr(today);
  let date = fallbackDateStr || todayStr;
  let scheduledTime: string | undefined;
  let durationMinutes: number | undefined;
  let category: TaskCategory = 'routine';
  let priority: 'low' | 'medium' | 'high' = 'medium';
  let isRecurring = false;
  let recurrenceType: TaskRecurrenceType = 'none';
  let recurrenceWeekdays: number[] | undefined;
  let recurrenceMonthDay: number | undefined;
  let recurrenceIntervalDays: number | undefined;
  let targetAmount: number | undefined;
  let unit: string | undefined;

  // 1. Hashtags / Category detection
  const hashtagMap: { regex: RegExp; cat: TaskCategory; label: string; inbox?: boolean }[] = [
    { regex: /#inbox\b/i, cat: 'custom', label: 'Inbox', inbox: true },
    { regex: /#(treino|academia|saude|saúde|fisico|físico|corrida)\b/i, cat: 'workout', label: 'Saúde Física' },
    { regex: /#(financas|finanças|financeiro|pagar|contas|dinheiro)\b/i, cat: 'finance', label: 'Finanças' },
    { regex: /#(mental|estudo|estudos|leitura|meta|mente)\b/i, cat: 'goal', label: 'Mentalidade' },
    { regex: /#(rotina|prioridade|habito|hábito)\b/i, cat: 'routine', label: 'Prioridade' },
    { regex: /#(trabalho|projeto|reuniao|reunião|custom|pessoal)\b/i, cat: 'custom', label: 'Trabalho / Geral' },
  ];

  for (const h of hashtagMap) {
    if (h.regex.test(working)) {
      if (h.inbox) {
        date = 'inbox';
        detectedHints.push('Inbox (sem data)');
      } else {
        category = h.cat;
        detectedHints.push(h.label);
      }
      working = working.replace(h.regex, ' ').trim();
    }
  }

  // Fallback category inference from natural keywords
  if (category === 'routine') {
    if (/\b(pagar|fatura|boleto|pix|imposto|banco|aluguel|internet)\b/i.test(working)) {
      category = 'finance';
      detectedHints.push('Finanças');
    } else if (/\b(treino|correr|corrida|academia|hiit|flex[ãa]o|cardio|muscula[çc][ãa]o)\b/i.test(working)) {
      category = 'workout';
      detectedHints.push('Saúde Física');
    } else if (/\b(estudar|ler|livro|meditar|curso|revis[ãa]o)\b/i.test(working)) {
      category = 'goal';
      detectedHints.push('Mentalidade');
    } else if (/\b(reuni[ãa]o|call|cliente|deploy|projeto|enviar e-?mail)\b/i.test(working)) {
      category = 'custom';
      detectedHints.push('Trabalho / Geral');
    }
  }

  // 2. Priority markers
  if (/(!alta|!urgente|\burgente\b)/i.test(working)) {
    priority = 'high';
    detectedHints.push('Alta prioridade');
    working = working.replace(/(!alta|!urgente)/gi, ' ').trim();
  } else if (/!baixa\b/i.test(working)) {
    priority = 'low';
    working = working.replace(/!baixa\b/gi, ' ').trim();
  }

  // 3. Recurrence patterns
  const afterCompMatch = working.match(/\b(?:a cada\s+)?(\d+)\s+dias?\s+ap[óo]s\s+concluir\b/i);
  if (afterCompMatch) {
    const days = Math.max(1, parseInt(afterCompMatch[1], 10));
    isRecurring = true;
    recurrenceType = 'after_completion';
    recurrenceIntervalDays = days;
    detectedHints.push(`Repete ${days}d após concluir`);
    working = working.replace(afterCompMatch[0], ' ').trim();
  } else {
    const monthlyDayMatch = working.match(/\btod[oa]\s+dia\s+(\d{1,2})\b/i);
    if (monthlyDayMatch) {
      const mDay = Math.min(31, Math.max(1, parseInt(monthlyDayMatch[1], 10)));
      isRecurring = true;
      recurrenceType = 'monthly';
      recurrenceMonthDay = mDay;
      const candidate = new Date(today.getFullYear(), today.getMonth(), mDay);
      if (getLocalDateStr(candidate) < todayStr) {
        candidate.setMonth(candidate.getMonth() + 1);
      }
      date = getLocalDateStr(candidate);
      detectedHints.push(`Todo dia ${mDay}`);
      working = working.replace(monthlyDayMatch[0], ' ').trim();
    } else if (/\b(todo\s+dia|todos\s+os\s+dias|diariamente|di[áa]rio)\b/i.test(working)) {
      isRecurring = true;
      recurrenceType = 'daily';
      detectedHints.push('Todo dia');
      working = working.replace(/\b(todo\s+dia|todos\s+os\s+dias|diariamente|di[áa]rio)\b/gi, ' ').trim();
    } else {
      for (const wd of WEEKDAY_NAMES) {
        const weeklyRegex = new RegExp(`\\btod[oa]\\s+${wd.pattern.source.slice(2, -2)}\\b`, 'i');
        if (weeklyRegex.test(working)) {
          isRecurring = true;
          recurrenceType = 'weekly';
          recurrenceWeekdays = [wd.day];
          detectedHints.push(`Toda ${wd.label}`);
          working = working.replace(weeklyRegex, ' ').trim();
          break;
        }
      }
    }
  }

  // 4. Relative & explicit dates (if not already inbox/monthly)
  if (date !== 'inbox') {
    if (/\bsem\s+data\b/i.test(working)) {
      date = 'inbox';
      detectedHints.push('Inbox (sem data)');
      working = working.replace(/\bsem\s+data\b/gi, ' ').trim();
    } else if (/\bdepois\s+de\s+amanh[ãa]\b/i.test(working)) {
      date = addDaysToDateStr(todayStr, 2);
      detectedHints.push('Depois de amanhã');
      working = working.replace(/\bdepois\s+de\s+amanh[ãa]\b/gi, ' ').trim();
    } else if (/\bamanh[ãa]\b/i.test(working)) {
      date = addDaysToDateStr(todayStr, 1);
      detectedHints.push('Amanhã');
      working = working.replace(/\bamanh[ãa]\b/gi, ' ').trim();
    } else if (/\bhoje\b/i.test(working)) {
      date = todayStr;
      detectedHints.push('Hoje');
      working = working.replace(/\bhoje\b/gi, ' ').trim();
    } else {
      const slashDateMatch = working.match(/\b(\d{1,2})\/(\d{1,2})\b/);
      if (slashDateMatch) {
        const d = Math.min(31, Math.max(1, parseInt(slashDateMatch[1], 10)));
        const m = Math.min(12, Math.max(1, parseInt(slashDateMatch[2], 10)));
        const cand = new Date(today.getFullYear(), m - 1, d);
        if (getLocalDateStr(cand) < todayStr) {
          cand.setFullYear(cand.getFullYear() + 1);
        }
        date = getLocalDateStr(cand);
        detectedHints.push(`${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`);
        working = working.replace(slashDateMatch[0], ' ').trim();
      } else if (recurrenceType === 'none') {
        for (const wd of WEEKDAY_NAMES) {
          if (wd.pattern.test(working)) {
            const diff = (wd.day - today.getDay() + 7) % 7 || 7;
            date = addDaysToDateStr(todayStr, diff);
            detectedHints.push(wd.label);
            working = working.replace(wd.pattern, ' ').trim();
            break;
          }
        }
      }
    }
  }

  // 5. Time detection ("às 14h", "às 14:30", "14h30", "09:00")
  const timeMatch = working.match(/\b(?:[àa]s?\s*)?(\d{1,2})(?:h(\d{2})?|:(\d{2}))\b/i);
  if (timeMatch) {
    const hour = parseInt(timeMatch[1], 10);
    const min = parseInt(timeMatch[2] || timeMatch[3] || '0', 10);
    if (hour >= 0 && hour <= 23 && min >= 0 && min <= 59) {
      scheduledTime = `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
      detectedHints.push(scheduledTime);
      working = working.replace(timeMatch[0], ' ').trim();
    }
  }

  // 6. Duration detection ("45m", "30 min", "1h", "90min")
  const durMatch = working.match(/\b(\d{1,3})\s*(min(?:utos?)?|m|horas?|h)\b/i);
  if (durMatch && !/\b(ml|metros?)\b/i.test(durMatch[0])) {
    const val = parseInt(durMatch[1], 10);
    const isHours = /^h/i.test(durMatch[2]);
    const mins = isHours ? val * 60 : val;
    if (mins >= 5 && mins <= 480) {
      durationMinutes = mins;
      detectedHints.push(`${mins} min`);
      // Only strip explicit short token like "45m" or "1h" at edge, keep natural phrases like "30 minutos de Hiit" intact
      if (/^\d{1,3}(?:m|h)$/i.test(durMatch[0].trim())) {
        working = working.replace(durMatch[0], ' ').trim();
      }
    }
  }

  // 7. Quantitative target detection ("5 km", "2000 ml", "15 páginas")
  const targetMatch = working.match(/\b(\d+(?:[.,]\d+)?)\s*(km|ml|l|litros?|p[áa]ginas?|p[áa]g|reps?|metros?)\b/i);
  if (targetMatch) {
    targetAmount = parseFloat(targetMatch[1].replace(',', '.'));
    unit = targetMatch[2].toLowerCase();
  }

  const cleanTitle = working.replace(/\s{2,}/g, ' ').trim() || raw.trim();

  let xpReward = 10;
  if (category === 'workout') xpReward = 30;
  else if (category === 'finance') xpReward = 20;
  else if (category === 'goal') xpReward = 40;
  if (priority === 'high') xpReward += 10;

  return {
    title: cleanTitle,
    date,
    scheduledTime,
    durationMinutes: durationMinutes || (scheduledTime ? 45 : undefined),
    category,
    priority,
    isRecurring,
    recurrenceType,
    recurrenceWeekdays,
    recurrenceMonthDay,
    recurrenceIntervalDays,
    targetAmount,
    unit,
    xpReward,
    detectedHints: Array.from(new Set(detectedHints)),
  };
}

export function doesTaskApplyOnDate(task: Task, dateStr: string): boolean {
  if (task.isLongTerm || task.date === 'long_term' || task.date === 'inbox') return false;

  const recType: TaskRecurrenceType =
    task.recurrenceType || (task.isRecurring ? 'daily' : 'none');

  if (recType === 'none' || recType === 'after_completion') {
    return task.date === dateStr;
  }

  const startStr = task.baseDate || task.date;
  if (startStr && dateStr < startStr) return false;

  if (recType === 'daily') {
    return true;
  }

  const targetDate = parseDateStr(dateStr);
  if (!targetDate) return task.date === dateStr;

  if (recType === 'weekly') {
    const allowed = task.recurrenceWeekdays;
    if (!allowed || allowed.length === 0) {
      const startDate = parseDateStr(startStr);
      return startDate ? startDate.getDay() === targetDate.getDay() : true;
    }
    return allowed.includes(targetDate.getDay());
  }

  if (recType === 'monthly') {
    const targetDay = task.recurrenceMonthDay || (parseDateStr(startStr)?.getDate() ?? 1);
    const daysInTargetMonth = new Date(
      targetDate.getFullYear(),
      targetDate.getMonth() + 1,
      0
    ).getDate();
    return targetDate.getDate() === Math.min(targetDay, daysInTargetMonth);
  }

  return task.date === dateStr;
}

export function isTaskOverdue(task: Task, todayStr: string): boolean {
  if (task.completed || task.isLongTerm || task.date === 'long_term' || task.date === 'inbox') {
    return false;
  }
  const recType: TaskRecurrenceType =
    task.recurrenceType || (task.isRecurring ? 'daily' : 'none');
  if (recType !== 'none' && recType !== 'after_completion') return false;
  return Boolean(task.date && task.date < todayStr);
}

export function formatRecurrenceLabel(task: Task): string | null {
  const recType = task.recurrenceType || (task.isRecurring ? 'daily' : 'none');
  if (recType === 'none') return null;
  if (recType === 'daily') return 'Todo dia';
  if (recType === 'weekly') {
    const names = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    const days = (task.recurrenceWeekdays || []).map((d) => names[d]).filter(Boolean);
    return days.length > 0 ? `Semanal (${days.join(', ')})` : 'Semanal';
  }
  if (recType === 'monthly') {
    return `Todo dia ${task.recurrenceMonthDay || 1}`;
  }
  if (recType === 'after_completion') {
    return `${task.recurrenceIntervalDays || 7}d após concluir`;
  }
  return null;
}

export function sanitizeExternalUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function exportTasksToICS(tasks: Task[]): boolean {
  const exportable = tasks.filter(
    (t) => !t.completed && t.date && /^\d{4}-\d{2}-\d{2}$/.test(t.date)
  );
  if (exportable.length === 0) return false;

  const pad = (n: number) => String(n).padStart(2, '0');
  const formatIcsStamp = (dateStr: string, timeStr: string, addMinutes = 0) => {
    const [y, m, d] = dateStr.split('-').map(Number);
    const [hh, mm] = timeStr.split(':').map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1, hh || 9, (mm || 0) + addMinutes, 0);
    return `${dt.getFullYear()}${pad(dt.getMonth() + 1)}${pad(dt.getDate())}T${pad(dt.getHours())}${pad(dt.getMinutes())}00`;
  };

  const escapeICS = (s: string) =>
    s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Evolux//Task Planner//PT-BR',
    'CALSCALE:GREGORIAN',
  ];

  const nowStamp = `${new Date().toISOString().replace(/[-:]/g, '').split('.')[0]}Z`;

  for (const t of exportable) {
    const startTime = t.scheduledTime || '09:00';
    const duration = t.durationMinutes || 45;
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${t.id}@evolux.app`);
    lines.push(`DTSTAMP:${nowStamp}`);
    lines.push(`DTSTART:${formatIcsStamp(t.date, startTime, 0)}`);
    lines.push(`DTEND:${formatIcsStamp(t.date, startTime, duration)}`);
    lines.push(`SUMMARY:${escapeICS(t.title)}`);
    if (t.notes) {
      lines.push(`DESCRIPTION:${escapeICS(t.notes)}`);
    }
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `evolux-agenda-${getLocalDateStr(new Date())}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return true;
}
