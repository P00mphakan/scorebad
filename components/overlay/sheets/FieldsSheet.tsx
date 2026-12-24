'use client';

import { useEffect, useState } from 'react';
import { Activity, Flame, Heart, Timer } from 'lucide-react';
import {
  DEFAULT_FITNESS_DATA,
  isFitnessTemplate,
  TOURNAMENT_TITLES,
  type FieldVisibility,
  type FitnessTelemetryData,
  type MatchOverlayData,
  type TemplateId,
  type TournamentTitleMode,
} from '@/lib/overlay/types';

function NumericField({
  value,
  max,
  placeholder,
  onChange,
}: {
  value: number;
  max: number;
  placeholder?: string;
  onChange: (next: number) => void;
}) {
  const [text, setText] = useState<string>(value === 0 ? '' : String(value));

  useEffect(() => {
    const parsed = text === '' ? 0 : parseInt(text, 10);
    if (parsed !== value) {
      setText(value === 0 ? '' : String(value));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <input
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      value={text}
      placeholder={placeholder ?? '0'}
      onChange={(e) => {
        const digits = e.target.value.replace(/[^0-9]/g, '');
        if (digits === '') {
          setText('');
          onChange(0);
          return;
        }
        // Strip any leading zeros so typing after clear never yields "0299"
        const normalized = String(Math.min(max, parseInt(digits, 10)));
        setText(normalized);
        onChange(Number(normalized));
      }}
      className="h-9 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-900 placeholder:text-slate-300 focus:border-purple-600 focus:outline-none"
    />
  );
}

interface FieldsSheetProps {
  match: MatchOverlayData;
  visibility: FieldVisibility;
  activeTemplateId?: TemplateId;
  onChangeMatch: (patch: Partial<MatchOverlayData>) => void;
  onChangeVisibility: (patch: Partial<FieldVisibility>) => void;
}

const TITLE_MODES: Array<{ id: TournamentTitleMode; label: string }> = [
  { id: 'cmu', label: 'CMU 2569' },
  { id: 'neutral', label: 'ทั่วไป 2569' },
  { id: 'custom', label: 'กำหนดเอง' },
  { id: 'hidden', label: 'ซ่อน' },
];

const VISIBILITY_ITEMS: Array<{
  key: keyof FieldVisibility;
  label: string;
  hint: string;
}> = [
  { key: 'showTournamentTitle', label: 'ชื่อรายการแข่งขัน', hint: 'Tournament Title' },
  { key: 'showMatchMeta', label: 'วันและลำดับแมตช์', hint: 'DAY X • MATCH #XX' },
  { key: 'showTeamAbbr', label: 'รหัสคณะ / ทีม', hint: 'เช่น DENT vs ENG' },
  { key: 'showOrgLogo', label: 'โลโก้หน่วยงาน / คณะ', hint: 'ตราสัญลักษณ์คณะ/หน่วยงาน' },
  { key: 'showPlayerNames', label: 'รายชื่อนักกีฬา', hint: 'เดี่ยว / คู่' },
  { key: 'showSetScore', label: 'สกอร์เซต (ตัวใหญ่)', hint: 'เช่น 2 - 1' },
  { key: 'showGameScores', label: 'คะแนนแต่ละเกม', hint: 'เช่น 21-18 19-21 21-15' },
  { key: 'showMedal', label: 'เหรียญรางวัล', hint: 'ทอง / เงิน / ทองแดง' },
  { key: 'showMaxSmash', label: 'ความเร็วลูกตบ', hint: 'MAX SMASH KM/H' },
  { key: 'showExtraStats', label: 'ข้อมูลเพิ่มเติม', hint: 'ประเภท / รอบ / เวลา / สนาม / ไม้' },
];

export default function FieldsSheet({
  match,
  visibility,
  activeTemplateId,
  onChangeMatch,
  onChangeVisibility,
}: FieldsSheetProps) {
  const fitness: FitnessTelemetryData = {
    ...DEFAULT_FITNESS_DATA,
    ...(match.fitness ?? {}),
  };
  const isFitnessActive = activeTemplateId ? isFitnessTemplate(activeTemplateId) : false;

  const updateFitness = (patch: Partial<FitnessTelemetryData>) => {
    onChangeMatch({
      fitness: {
        ...fitness,
        ...patch,
      },
    });
  };
  const handleSelectTitleMode = (mode: TournamentTitleMode) => {
    if (mode === 'cmu') {
      onChangeMatch({
        tournamentMode: 'cmu',
        tournamentTitle: TOURNAMENT_TITLES.cmu,
      });
      onChangeVisibility({ showTournamentTitle: true });
    } else if (mode === 'neutral') {
      onChangeMatch({
        tournamentMode: 'neutral',
        tournamentTitle: TOURNAMENT_TITLES.neutral,
      });
      onChangeVisibility({ showTournamentTitle: true });
    } else if (mode === 'custom') {
      onChangeMatch({
        tournamentMode: 'custom',
        tournamentTitle: match.tournamentTitle || TOURNAMENT_TITLES.neutral,
      });
      onChangeVisibility({ showTournamentTitle: true });
    } else {
      onChangeMatch({ tournamentMode: 'hidden' });
      onChangeVisibility({ showTournamentTitle: false });
    }
  };

  const handleToggleField = (key: keyof FieldVisibility) => {
    const nextVal = !visibility[key];
    onChangeVisibility({ [key]: nextVal });
    if (key === 'showTournamentTitle') {
      if (!nextVal) {
        onChangeMatch({ tournamentMode: 'hidden' });
      } else if (match.tournamentMode === 'hidden') {
        onChangeMatch({
          tournamentMode: 'cmu',
          tournamentTitle: match.tournamentTitle || TOURNAMENT_TITLES.cmu,
        });
      }
    }
  };

  const fitnessEditorCard = (
    <div className="rounded-2xl border border-purple-200/80 bg-gradient-to-br from-purple-50/80 via-white to-orange-50/50 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
          <Activity className="h-3.5 w-3.5 text-purple-700" />
          <span>ข้อมูลออกกำลังกาย (กรอกเองจากแอป Health / นาฬิกา)</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <label className="block">
          <span className="mb-0.5 flex items-center gap-1 text-[10px] font-semibold text-slate-500">
            <Heart className="h-3 w-3 text-rose-500" /> Avg HR (bpm)
          </span>
          <NumericField
            value={fitness.avgHrBpm}
            max={240}
            placeholder="152"
            onChange={(n) => updateFitness({ avgHrBpm: n })}
          />
        </label>

        <label className="block">
          <span className="mb-0.5 flex items-center gap-1 text-[10px] font-semibold text-slate-500">
            <Heart className="h-3 w-3 text-purple-600" /> Max HR (bpm)
          </span>
          <NumericField
            value={fitness.maxHrBpm}
            max={250}
            placeholder="178"
            onChange={(n) => updateFitness({ maxHrBpm: n })}
          />
        </label>

        <label className="block">
          <span className="mb-0.5 flex items-center gap-1 text-[10px] font-semibold text-slate-500">
            <Flame className="h-3 w-3 text-orange-500" /> Calories (kcal)
          </span>
          <NumericField
            value={fitness.caloriesKcal}
            max={9999}
            placeholder="485"
            onChange={(n) => updateFitness({ caloriesKcal: n })}
          />
        </label>

        <label className="block">
          <span className="mb-0.5 flex items-center gap-1 text-[10px] font-semibold text-slate-500">
            <Timer className="h-3 w-3 text-emerald-600" /> เวลาเล่น (นาที)
          </span>
          <NumericField
            value={fitness.durationMin}
            max={600}
            placeholder="45"
            onChange={(n) => updateFitness({ durationMin: n })}
          />
        </label>

        <label className="block">
          <span className="mb-0.5 block text-[10px] font-semibold text-slate-500">
            Activity
          </span>
          <input
            type="text"
            value={fitness.activityLabel}
            onChange={(e) => updateFitness({ activityLabel: e.target.value })}
            placeholder="BADMINTON"
            className="h-9 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-900 focus:border-purple-600 focus:outline-none"
          />
        </label>

        <label className="block">
          <span className="mb-0.5 block text-[10px] font-semibold text-slate-500">
            สถานที่ / แท็ก
          </span>
          <input
            type="text"
            value={fitness.venueTag}
            onChange={(e) => updateFitness({ venueTag: e.target.value })}
            placeholder="CMU Gym"
            className="h-9 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-900 focus:border-purple-600 focus:outline-none"
          />
        </label>
      </div>
    </div>
  );

  return (
    <div className="space-y-3 pb-1 font-['Prompt',sans-serif]">
      {/* Put Fitness Manual Input on top when a Fitness widget layer is selected */}
      {isFitnessActive && fitnessEditorCard}

      {/* Tournament Title 1-Tap Switcher */}
      <div className="rounded-2xl border border-slate-200/80 bg-slate-50/90 p-2.5">
        <div className="mb-1.5 text-[11px] font-semibold text-slate-600">
          ชื่อรายการแข่งขัน (1-Tap Switch)
        </div>
        <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-200/70 p-1">
          {TITLE_MODES.map((opt) => {
            const active = match.tournamentMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelectTitleMode(opt.id)}
                className={`min-h-[34px] rounded-lg px-1.5 text-[11px] font-semibold transition-all ${
                  active
                    ? 'bg-purple-700 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {match.tournamentMode === 'custom' && (
          <input
            type="text"
            value={match.tournamentTitle}
            onChange={(e) =>
              onChangeMatch({ tournamentTitle: e.target.value })
            }
            placeholder="พิมพ์ชื่อรายการแข่งขัน..."
            className="mt-2 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-purple-600 focus:outline-none"
          />
        )}

        {match.tournamentMode !== 'hidden' && match.tournamentMode !== 'custom' && (
          <div className="mt-1.5 truncate px-1 text-[11px] text-slate-500">
            แสดงผล:{' '}
            <span className="font-semibold text-slate-800">
              {match.tournamentTitle}
            </span>
          </div>
        )}
      </div>

      {/* Field Visibility iOS Toggle List */}
      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        {VISIBILITY_ITEMS.map((item) => {
          const checked = visibility[item.key];
          return (
            <div
              key={item.key}
              className="flex min-h-[46px] items-center justify-between rounded-2xl border border-slate-200/80 bg-white px-3 py-1.5"
            >
              <div className="min-w-0 pr-2">
                <div className="truncate text-xs font-semibold text-slate-800">
                  {item.label}
                </div>
                <div className="truncate text-[10px] text-slate-500">
                  {item.hint}
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={checked}
                aria-label={item.label}
                onClick={() => handleToggleField(item.key)}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                  checked ? 'bg-emerald-500' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-md transition-transform ${
                    checked ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          );
        })}

        {/* Total Points Auto-Calc Toggle */}
        <div className="flex min-h-[46px] items-center justify-between rounded-2xl border border-slate-200/80 bg-white px-3 py-1.5">
          <div className="min-w-0 pr-2">
            <div className="truncate text-xs font-semibold text-slate-800">
              คะแนนรวม (Total PTS)
            </div>
            <div className="truncate text-[10px] text-slate-500">
              คำนวณอัตโนมัติจากคะแนนเกม
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={Boolean(match.showTotalPoints)}
            aria-label="คะแนนรวม Total PTS"
            onClick={() =>
              onChangeMatch({ showTotalPoints: !match.showTotalPoints })
            }
            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
              match.showTotalPoints ? 'bg-emerald-500' : 'bg-slate-300'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-md transition-transform ${
                match.showTotalPoints ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </div>
      {/* Put Fitness Manual Input below when on scoreboard layer */}
      {!isFitnessActive && fitnessEditorCard}
    </div>
  );
}
