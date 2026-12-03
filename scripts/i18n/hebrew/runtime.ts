import type { TranslationDictionary } from '../core.ts';
import { findTranslation } from '../core.ts';
import { installRuntimeTranslation } from '../runtime.ts';

declare global {
  interface Window {
    courseHebrewDictionary?: TranslationDictionary;
  }
}

const duration = (value: string): string =>
  value.replace(/меньше минуты/giu, 'פחות מדקה').replace(/≈\s*(\d+)\s*мин/giu, 'כ־$1 דקות');

const dictionary = window.courseHebrewDictionary ?? {};

const dynamicHebrew = (value: string): string | undefined => {
  const title = /^(.*?) · AI PDLC Learning$/u.exec(value.trim());
  if (title) {
    const translated = findTranslation(title[1]!, dictionary);
    if (translated) return translated + ' · AI PDLC Learning';
  }
  const film = /^Ролик (\d+:\d{2})(?: · (.+))?$/u.exec(value);
  if (film) {
    const title = film[2] && (findTranslation(film[2], dictionary) ?? film[2]);
    return 'סרטון ' + film[1] + (title ? ' · ' + title : '');
  }
  const copy = /^Скопировать: ([\s\S]*)$/u.exec(value);
  if (copy) return 'העתקה: ' + (findTranslation(copy[1]!, dictionary) ?? copy[1]);
  const months = /^([\d\s.,]+) мес\.$/u.exec(value);
  if (months) return months[1] + ' חודשים';
  const progress = /^(пройдено|осталось) ≈ (\d+) мин( роликов| ·)?$/u.exec(value.trim());
  if (progress)
    return (
      (progress[1] === 'осталось' ? 'נותרו ' : 'הושלמו ') +
      'כ־' +
      progress[2] +
      ' דקות' +
      (progress[3] === ' роликов' ? ' של סרטונים' : (progress[3] ?? ''))
    );
  const status = /^(.*) — (пройден|вы смотрите|самопроверка пройдена)$/u.exec(value.trim());
  if (status) {
    const step = findTranslation(status[1]!, dictionary) ?? status[1]!;
    return (
      step +
      ' — ' +
      ({
        пройден: 'הושלם',
        'вы смотрите': 'אתם כאן',
        'самопроверка пройдена': 'הבדיקה העצמית הושלמה',
      }[status[2]!] ?? '')
    );
  }
  const match =
    /^На этом шаге вы провели (.+?), на всём маршруте — (.+?)\. Время хранится только в этом браузере и никуда не отправляется; считается, пока вкладка на экране\.$/u.exec(
      value.trim(),
    );
  if (!match) return undefined;
  return `הזמן שלכם בשלב הזה: ${duration(match[1]!)}. במסלול כולו: ${duration(match[2]!)}. הזמן נשמר רק בדפדפן הזה ואינו נשלח לשום מקום. הספירה פועלת רק כשהלשונית מוצגת.`;
};

installRuntimeTranslation(dictionary, document, {
  locale: 'he',
  translateDynamicText: dynamicHebrew,
});
