import React from 'react';
import { ExternalLink, Scale, ShieldAlert } from 'lucide-react';
import { useI18n } from '../hooks/useI18n.ts';
import { AppDialog } from './ui.tsx';

interface LegalModalProps {
  open: boolean;
  onClose: () => void;
}

export const LegalModal: React.FC<LegalModalProps> = ({ open, onClose }) => {
  const { lang } = useI18n();
  const isSi = lang === 'si';

  return (
    <AppDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      maxWidthClass="max-w-xl"
      title={isSi ? 'ප්‍රකාශන හිමිකම් සහ භාවිත කොන්දේසි' : 'Copyright & Terms of Use'}
      description={
        isSi
          ? '© 2027 archaryblade · Thantra Nous'
          : '© 2027 archaryblade · Thantra Nous'
      }
    >
      <div className="mt-4 space-y-5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
        {/* Blunt Zero-Liability Warning */}
        <section className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-4 text-slate-800 dark:text-rose-100">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
            <div className="space-y-1.5">
              <h3 className="text-sm font-bold text-rose-700 dark:text-rose-300">
                {isSi
                  ? 'කිසිදු වගකීමක් නොගනු ලැබේ — ඔබේම අවදානමෙන් භාවිතා කරන්න'
                  : 'Zero Liability — Use Strictly at Your Own Risk'}
              </h3>
              <p className="text-xs leading-relaxed sm:text-[13px]">
                {isSi
                  ? 'මෙම යෙදුම සහ එහි සියලුම සේවාවන් "පවතින ආකාරයටම" (AS IS) සපයනු ලැබේ. මෙය භාවිතා කිරීම නිසා ඔබට ඇතිවන කිසිදු ශාරීරික, මානසික, චිත්තවේගීය, සෞඛ්‍ය, නින්ද නොයාම, ඇස් වෙහෙස, ආතතිය, අධික වෙහෙස (burnout), අධ්‍යාපනික, මූල්‍යමය, දත්ත අහිමිවීම හෝ වෙනත් ඕනෑම හානියකට නිර්මාතෘ (archaryblade) කිසිදු ආකාරයකින් වගකියන්නේ නැත. යෙදුම භාවිතා කිරීමෙන් ඔබ එම සියලුම අවදානම 100% ක් ඔබම භාරගනී.'
                  : 'This app and all its services are provided strictly "AS IS" and "AS AVAILABLE", with zero warranties of any kind. The creator (archaryblade) takes zero responsibility and zero liability for anything physical, mental, emotional, health-related, or otherwise that happens to you while or after using this app — including sleep loss, eye strain, stress, burnout, injuries, exam/academic outcomes, financial loss, or lost data. If you use it, every consequence is 100% on you.'}
              </p>
            </div>
          </div>
        </section>

        {/* Terms of Use */}
        <section className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {isSi ? 'භාවිත කොන්දේසි' : 'Terms of Use'}
          </h3>
          <ul className="list-disc space-y-1.5 pl-5 text-xs sm:text-[13px]">
            <li>
              {isSi
                ? 'කිසිදු වගකීමක් නැත: කාල ගණක, අධ්‍යයන සැලසුම්, ශබ්ද මෙවලම්, කැමරා නිදිමත හඳුනාගැනීම, අන්තර්ක්‍රියාකාරී රසායනාගාර, කුඩා ක්‍රීඩා, සහ හවුල් අධ්‍යයන කාමර ඇතුළු කිසිදු විශේෂාංගයක් වෛද්‍ය, මනෝවිද්‍යාත්මක, ආරක්ෂක, හෝ වෘත්තීය උපදෙස් නොවේ.'
                : 'No guarantees or professional advice: schedules, timers, audio tools, camera wakefulness checks, lab simulators, peer rooms, leaderboards, and hidden mini-games are not medical, psychological, safety, or academic advice.'}
            </li>
            <li>
              {isSi
                ? 'ඔබේ පෞද්ගලික විවේකය සහ සෞඛ්‍යය රැකගැනීම ඔබේ වගකීමකි. වෙහෙස දැනේ නම් වහාම නතර කර විවේක ගන්න.'
                : 'Managing your own rest, eyesight, posture, hydration, mental health, and exam preparation is completely your responsibility. Stop and rest whenever you need to.'}
            </li>
            <li>
              {isSi
                ? 'දත්ත සුරැකීම: බ්‍රව්සරයේ ගබඩා වන දත්ත මැකී යා හැක. වැදගත් තොරතුරු ඔබ විසින්ම බැකප් (export) කරගන්න.'
                : 'No data-loss liability: local browser storage or third-party cloud sync can fail, clear, or go offline at any time. Export your own backups.'}
            </li>
            <li>
              {isSi
                ? 'සේවාව ඕනෑම වේලාවක දැනුම්දීමකින් තොරව වෙනස් කිරීමට, නතර කිරීමට, හෝ වසා දැමීමට නිර්මාතෘට අයිතිය ඇත.'
                : 'Availability is not promised: features or services may change, break, or shut down at any time without notice.'}
            </li>
            <li>
              {isSi
                ? 'මෙම කොන්දේසිවලට ඔබ එකඟ නොවේ නම්, යෙදුම වහාම භාවිතා කිරීම නතර කරන්න.'
                : 'If you do not accept these terms, stop using the app immediately.'}
            </li>
          </ul>
        </section>

        {/* Copyright */}
        <section className="space-y-2 border-t border-slate-200/70 pt-4 dark:border-white/10">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <Scale className="h-3.5 w-3.5" />
            <span>{isSi ? 'ප්‍රකාශන හිමිකම්' : 'Copyright Notice'}</span>
          </div>
          <p className="text-xs sm:text-[13px]">
            {isSi
              ? '© 2027 archaryblade · Thantra Nous. මුල් යෙදුම් කේතය, නිර්මාණය, සහ සන්නාමය archaryblade සතු වේ. අනවසරයෙන් පිටපත් කර වාණිජව බෙදා හැරීම තහනම්ය. තෙවන පාර්ශවීය පුස්තකාල, විවෘත මූලාශ්‍ර දත්ත සහ Freedoom වැනි WAD ගොනු ඒවායේ මුල් බලපත්‍රවලට යටත් වේ.'
              : '© 2027 archaryblade · Thantra Nous. Original application code, interface design, and branding belong to archaryblade. Unauthorized commercial redistribution is prohibited. Third-party open-source libraries, public syllabus materials, and bundled game assets (such as Freedoom) remain under their respective licenses.'}
          </p>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 pt-4 dark:border-white/10">
          <a
            href="https://github.com/archaryblade/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 underline decoration-slate-400/50 underline-offset-4 transition-colors hover:text-[var(--accent-primary)] dark:text-slate-200"
          >
            <span>github.com/archaryblade</span>
            <ExternalLink className="h-3 w-3" />
          </a>
          <button
            type="button"
            onClick={onClose}
            className="accent-btn rounded-lg px-4 py-2 text-xs font-semibold"
          >
            {isSi ? 'හරි, තේරුණා' : 'Got it'}
          </button>
        </div>
      </div>
    </AppDialog>
  );
};
