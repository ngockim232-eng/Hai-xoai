import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Eye,
  Flag,
  PartyPopper,
  RotateCcw,
  Shuffle,
  Sparkles,
  Star,
  XCircle,
} from 'lucide-react';
import { MangoItem, QuestionSet, QuizQuestion } from '../types/game';
import { MangoFruitSvg } from './MangoFruitSvg';
import { QUESTION_TYPE_META } from './QuestionBankModal';
import { TayNinhSaltJarSvg } from './StudentChibiRigs';

interface RevealModalProps {
  mangoes: MangoItem[];
  pickedTotal: number;
  remainingCount: number;
  pickCount: number;
  questionSets: QuestionSet[];
  activeQuestionSet: QuestionSet | null;
  currentQuestion: QuizQuestion | null;
  onSelectQuestionSet: (setId: string) => void;
  onDrawAnotherQuestion: () => void;
  onOpenQuestionBank: () => void;
  onChangePickCount: (count: number) => void;
  onContinue: () => void;
  onUndo: () => void;
  onFinishSession: () => void;
}

interface ConfettiPiece {
  id: number;
  left: number;
  delay: number;
  duration: number;
  color: string;
  size: number;
  drift: number;
  spin: number;
  round: boolean;
}

const CONFETTI_COLORS = [
  '#FF4D6D',
  '#FF9F1C',
  '#FFD60A',
  '#2EC4B6',
  '#38BDF8',
  '#A855F7',
  '#84CC16',
  '#F43F5E',
];

const MULTI_STUDENT_CARD_STYLES = [
  'border-rose-300 bg-gradient-to-r from-rose-50 via-amber-50 to-yellow-50 text-rose-950',
  'border-sky-300 bg-gradient-to-r from-sky-50 via-cyan-50 to-emerald-50 text-sky-950',
  'border-violet-300 bg-gradient-to-r from-fuchsia-50 via-purple-50 to-indigo-50 text-purple-950',
  'border-amber-300 bg-gradient-to-r from-amber-50 via-orange-50 to-rose-50 text-amber-950',
  'border-emerald-300 bg-gradient-to-r from-emerald-50 via-lime-50 to-yellow-50 text-emerald-950',
];

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;
const OPTION_BADGE_COLORS = [
  'bg-rose-500 text-white',
  'bg-sky-500 text-white',
  'bg-amber-500 text-white',
  'bg-violet-500 text-white',
];

export const RevealModal: React.FC<RevealModalProps> = ({
  mangoes,
  pickedTotal,
  remainingCount,
  pickCount,
  questionSets,
  activeQuestionSet,
  currentQuestion,
  onSelectQuestionSet,
  onDrawAnotherQuestion,
  onOpenQuestionBank,
  onChangePickCount,
  onContinue,
  onUndo,
  onFinishSession,
}) => {
  const [stage, setStage] = useState<'MANGO_GLOW' | 'CARD_OPEN'>('MANGO_GLOW');
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null);
  const [selectedBool, setSelectedBool] = useState<boolean | null>(null);
  const [showAnswerHint, setShowAnswerHint] = useState<boolean>(false);

  const primaryMango = mangoes[0];
  const batchKey = mangoes.map((m) => m.id).join('-');
  const questionKey = currentQuestion?.id ?? 'none';

  useEffect(() => {
    setStage('MANGO_GLOW');
    const timer = window.setTimeout(() => {
      setStage('CARD_OPEN');
    }, 360);
    return () => window.clearTimeout(timer);
  }, [batchKey]);

  useEffect(() => {
    setSelectedChoice(null);
    setSelectedBool(null);
    setShowAnswerHint(false);
  }, [questionKey, batchKey]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'BUTTON' || target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      if (stage === 'CARD_OPEN' && e.key === 'Enter') {
        e.preventDefault();
        onContinue();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [stage, onContinue]);

  const confettiPieces = useMemo<ConfettiPiece[]>(() => {
    return Array.from({ length: 58 }, (_, idx) => ({
      id: idx,
      left: 2 + ((idx * 23) % 96),
      delay: (idx % 10) * 0.06,
      duration: 1.9 + (idx % 5) * 0.34,
      color: CONFETTI_COLORS[idx % CONFETTI_COLORS.length],
      size: 9 + (idx % 4) * 3,
      drift: ((idx % 9) - 4) * 36,
      spin: 360 + (idx % 4) * 180,
      round: idx % 3 === 0,
    }));
  }, [batchKey]);

  if (!primaryMango) return null;

  const isMcCorrect =
    currentQuestion?.type === 'multiple_choice' &&
    selectedChoice !== null &&
    selectedChoice === currentQuestion.correctIndex;
  const isTfCorrect =
    currentQuestion?.type === 'true_false' &&
    selectedBool !== null &&
    selectedBool === currentQuestion.correctBool;

  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/42 backdrop-blur-[3px] p-4 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="revealed-student-name"
    >
      {/* Vibrant Multi-Color Confetti Celebration */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {confettiPieces.map((p) => (
          <span
            key={p.id}
            style={{
              position: 'absolute',
              top: '-24px',
              left: `${p.left}%`,
              width: `${p.size}px`,
              height: p.round ? `${p.size}px` : `${p.size * 0.56}px`,
              borderRadius: p.round ? '9999px' : '3px',
              backgroundColor: p.color,
              boxShadow: '0 2px 6px rgba(0,0,0,0.12)',
              animation: `confetti-fall ${p.duration}s linear ${p.delay}s infinite`,
              ['--drift' as string]: `${p.drift}px`,
              ['--spin' as string]: `${p.spin}deg`,
            }}
          />
        ))}
      </div>

      {stage === 'MANGO_GLOW' ? (
        /* Glowing Mango + Muối Tây Ninh zoom intro */
        <div
          onClick={() => setStage('CARD_OPEN')}
          className="animate-reveal-pop flex max-w-xl cursor-pointer flex-col items-center justify-center text-center"
        >
          <div className="relative flex h-64 w-80 items-center justify-center">
            <div className="absolute inset-2 rounded-full bg-gradient-to-tr from-amber-300/65 via-pink-300/45 to-sky-300/55 blur-2xl" />
            <svg viewBox="-82 -60 164 120" className="relative h-60 w-80 drop-shadow-2xl">
              <g transform="translate(-14, 2) scale(1.24)">
                <MangoFruitSvg
                  variant={primaryMango.colorVariant}
                  uid={`zoom-${primaryMango.id}`}
                  magicGlow={true}
                />
              </g>
              <g transform="translate(46, 16) scale(1.5) rotate(10)">
                <TayNinhSaltJarSvg />
              </g>
            </svg>
          </div>
          <div className="mt-2 rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-amber-50 via-rose-50 to-sky-50 px-7 py-3 shadow-xl">
            <p className="font-display text-xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-orange-600 via-rose-600 to-violet-600 md:text-2xl">
              “Ú òa! Tìm thấy ngôi sao may mắn rồi!”
            </p>
          </div>
        </div>
      ) : (
        /* Vibrant Rainbow-Festive Celebration Card + Interactive Question Panel */
        <div className="animate-reveal-pop relative my-auto w-full max-w-3xl rounded-[28px] bg-gradient-to-br from-rose-500 via-amber-400 via-50% to-sky-500 p-[4px] shadow-[0_26px_80px_rgba(24,20,56,0.48)]">
          <div className="relative rounded-[24px] bg-gradient-to-b from-[#FFFDF9] via-[#FFF9EE] to-[#F4FFF7] px-5 py-6 text-center sm:px-8 sm:py-7">
            {/* Festive colorful corner stars */}
            <Star
              className="pointer-events-none absolute -top-5 -left-5 h-12 w-12 fill-amber-400 text-orange-500 drop-shadow-md"
              style={{ animation: 'star-burst 0.65s ease-out forwards' }}
            />
            <Star
              className="pointer-events-none absolute -top-4 -right-5 h-10 w-10 fill-fuchsia-400 text-purple-600 drop-shadow-md"
              style={{ animation: 'star-burst 0.8s ease-out forwards' }}
            />
            <Star
              className="pointer-events-none absolute -bottom-4 left-7 h-8 w-8 fill-sky-400 text-blue-600 drop-shadow-md"
              style={{ animation: 'star-burst 0.85s ease-out forwards' }}
            />
            <Star
              className="pointer-events-none absolute -bottom-5 right-9 h-9 w-9 fill-lime-400 text-emerald-600 drop-shadow-md"
              style={{ animation: 'star-burst 0.75s ease-out forwards' }}
            />

            {/* Top Radiant Golden Mango + Muối Tây Ninh Crest */}
            <div className="mx-auto -mt-16 mb-2.5 flex h-24 w-36 items-center justify-center rounded-full border-4 border-amber-400 bg-gradient-to-br from-yellow-100 via-rose-100 to-sky-100 shadow-lg ring-4 ring-white/90">
              <svg viewBox="-68 -50 136 100" className="h-24 w-32">
                <g transform="translate(-14, 2) scale(0.95)">
                  <MangoFruitSvg
                    variant={primaryMango.colorVariant}
                    uid={`crest-${primaryMango.id}`}
                    studentName={primaryMango.studentName}
                    isPicked={true}
                  />
                </g>
                <g transform="translate(32, 12) scale(1.1) rotate(12)">
                  <TayNinhSaltJarSvg />
                </g>
              </svg>
            </div>

            {/* Colorful Festive Banner */}
            <div className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-rose-500 via-orange-500 to-amber-500 px-4 py-1.5 text-xs font-extrabold tracking-wide text-white shadow-sm sm:text-sm">
              <PartyPopper className="h-4 w-4 shrink-0" />
              CHÚC MỪNG NGÔI SAO MAY MẮN TRẢ LỜI CÂU HỎI!
              <Sparkles className="h-4 w-4 shrink-0" />
            </div>

            {/* Vibrant Colorful Student Name(s) Showcase */}
            <div className="relative my-4 overflow-hidden rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-rose-100/90 via-amber-100/90 via-50% to-sky-100/90 px-5 py-5 shadow-inner">
              <div className="pointer-events-none absolute -top-10 -left-10 h-28 w-28 rounded-full bg-rose-300/35 blur-2xl" />
              <div className="pointer-events-none absolute -right-10 -bottom-10 h-28 w-28 rounded-full bg-sky-300/35 blur-2xl" />

              {mangoes.length === 1 ? (
                <div className="relative">
                  <p className="mb-1 text-xs font-extrabold uppercase tracking-widest text-orange-700">
                    Xin mời bạn
                  </p>
                  <h2
                    id="revealed-student-name"
                    className="font-display text-4xl font-black leading-tight tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-rose-600 via-orange-600 to-violet-700 drop-shadow-[0_2px_0_rgba(255,255,255,0.95)] sm:text-5xl md:text-6xl"
                    style={{ textWrap: 'balance' }}
                  >
                    {primaryMango.studentName}
                  </h2>
                </div>
              ) : (
                <div
                  id="revealed-student-name"
                  className="relative grid grid-cols-1 gap-2.5 sm:grid-cols-2"
                >
                  {mangoes.map((m, idx) => (
                    <div
                      key={m.id}
                      className={`flex items-center justify-center gap-2.5 rounded-2xl border-2 px-4 py-2.5 shadow-sm ${
                        MULTI_STUDENT_CARD_STYLES[idx % MULTI_STUDENT_CARD_STYLES.length]
                      }`}
                    >
                      <svg viewBox="-34 -42 68 84" className="h-10 w-9 shrink-0">
                        <MangoFruitSvg variant={m.colorVariant} uid={`rev-item-${m.id}`} />
                      </svg>
                      <span className="font-display text-lg font-black text-orange-600 tabular-nums">
                        {idx + 1}.
                      </span>
                      <span className="font-display text-2xl font-black truncate">
                        {m.studentName}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Interactive Question Panel linked to Question Bank */}
            <div className="mb-4 rounded-2xl border-2 border-indigo-200/90 bg-white/95 p-4 text-left shadow-sm">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {questionSets.length > 0 ? (
                    <div className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-1 text-xs font-extrabold text-indigo-800">
                      <BookOpen className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
                      <select
                        aria-label="Chọn bộ câu hỏi"
                        value={activeQuestionSet?.id ?? ''}
                        onChange={(e) => onSelectQuestionSet(e.target.value)}
                        className="max-w-[200px] bg-transparent pr-1 text-xs font-extrabold text-indigo-900 focus:outline-none cursor-pointer"
                      >
                        {questionSets.map((setItem) => (
                          <option key={setItem.id} value={setItem.id}>
                            {setItem.name} ({setItem.questions.length} câu)
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-100 px-2.5 py-1 text-xs font-extrabold text-indigo-800">
                      <BookOpen className="h-3.5 w-3.5" />
                      Bộ câu hỏi
                    </span>
                  )}
                  {currentQuestion && (
                    <span
                      className={`inline-flex items-center rounded-lg border px-2 py-0.5 text-[11px] font-bold ${
                        QUESTION_TYPE_META[currentQuestion.type].badgeClass
                      }`}
                    >
                      {QUESTION_TYPE_META[currentQuestion.type].shortLabel}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  {activeQuestionSet && activeQuestionSet.questions.length > 1 && (
                    <button
                      type="button"
                      onClick={onDrawAnotherQuestion}
                      className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-bold text-sky-700 transition-colors hover:bg-sky-100 cursor-pointer"
                    >
                      <Shuffle className="h-3.5 w-3.5" />
                      Đổi câu khác
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onOpenQuestionBank}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800 transition-colors hover:bg-amber-100 cursor-pointer"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    Bộ câu hỏi
                  </button>
                </div>
              </div>

              {!currentQuestion ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-stone-50 px-3.5 py-2.5 text-xs font-semibold text-stone-600">
                  <span>Bộ câu hỏi đang chọn chưa có câu nào.</span>
                  <button
                    type="button"
                    onClick={onOpenQuestionBank}
                    className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    + Thêm câu hỏi ngay
                  </button>
                </div>
              ) : (
                <div>
                  <p className="font-display text-base font-extrabold text-slate-900 sm:text-lg">
                    {currentQuestion.prompt}
                  </p>

                  {/* Multiple choice options */}
                  {currentQuestion.type === 'multiple_choice' && currentQuestion.options && (
                    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {currentQuestion.options.map((opt, idx) => {
                        if (!opt) return null;
                        const isPickedOpt = selectedChoice === idx;
                        const isRightOpt = currentQuestion.correctIndex === idx;
                        const showState = selectedChoice !== null;
                        let cardClass =
                          'border-slate-200 bg-slate-50/70 hover:border-indigo-400 hover:bg-indigo-50/60 text-slate-800';
                        if (showState) {
                          if (isRightOpt) {
                            cardClass = 'border-emerald-500 bg-emerald-100/90 text-emerald-950 ring-2 ring-emerald-300';
                          } else if (isPickedOpt) {
                            cardClass = 'border-rose-400 bg-rose-100/90 text-rose-950';
                          } else {
                            cardClass = 'border-slate-200 bg-slate-50/50 text-slate-500';
                          }
                        }

                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setSelectedChoice(idx)}
                            className={`flex items-center gap-2.5 rounded-xl border-2 px-3 py-2 text-left text-sm font-bold transition-all cursor-pointer ${cardClass}`}
                          >
                            <span
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-black ${
                                OPTION_BADGE_COLORS[idx % OPTION_BADGE_COLORS.length]
                              }`}
                            >
                              {OPTION_LETTERS[idx]}
                            </span>
                            <span className="flex-1">{opt}</span>
                            {showState && isRightOpt && (
                              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                            )}
                            {showState && isPickedOpt && !isRightOpt && (
                              <XCircle className="h-5 w-5 shrink-0 text-rose-600" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* True / False buttons */}
                  {currentQuestion.type === 'true_false' && (
                    <div className="mt-3 flex flex-wrap items-center gap-2.5">
                      {[true, false].map((val) => {
                        const isChosen = selectedBool === val;
                        const isRight = currentQuestion.correctBool === val;
                        const revealed = selectedBool !== null;
                        let cls =
                          'border-slate-200 bg-slate-50 text-slate-800 hover:border-indigo-400 hover:bg-indigo-50';
                        if (revealed) {
                          if (isRight) {
                            cls = 'border-emerald-500 bg-emerald-100 text-emerald-900 ring-2 ring-emerald-300';
                          } else if (isChosen) {
                            cls = 'border-rose-400 bg-rose-100 text-rose-900';
                          }
                        }
                        return (
                          <button
                            key={String(val)}
                            type="button"
                            onClick={() => setSelectedBool(val)}
                            className={`inline-flex items-center gap-2 rounded-xl border-2 px-5 py-2 text-sm font-extrabold transition-all cursor-pointer ${cls}`}
                          >
                            {val ? 'Đúng' : 'Sai'}
                            {revealed && isRight && (
                              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                            )}
                            {revealed && isChosen && !isRight && (
                              <XCircle className="h-4 w-4 text-rose-600" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Short answer / Fill blank hint reveal */}
                  {(currentQuestion.type === 'short_answer' ||
                    currentQuestion.type === 'fill_blank') && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
                      {currentQuestion.answerText ? (
                        showAnswerHint ? (
                          <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-sm font-extrabold text-emerald-900">
                            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                            Đáp án: {currentQuestion.answerText}
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setShowAnswerHint(true)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-1.5 text-xs font-extrabold text-amber-900 transition-colors hover:bg-amber-100 cursor-pointer"
                          >
                            <Eye className="h-4 w-4" />
                            Hiện đáp án gợi ý
                          </button>
                        )
                      ) : (
                        <span className="text-xs font-semibold text-stone-500">
                          (Câu hỏi mở — học sinh trả lời trực tiếp trước lớp)
                        </span>
                      )}
                    </div>
                  )}

                  {/* Interactive Feedback Toast */}
                  {((currentQuestion.type === 'multiple_choice' && selectedChoice !== null) ||
                    (currentQuestion.type === 'true_false' && selectedBool !== null)) && (
                    <div
                      className={`mt-2.5 inline-flex items-center gap-1.5 rounded-xl px-3 py-1 text-xs font-extrabold ${
                        isMcCorrect || isTfCorrect
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {isMcCorrect || isTfCorrect
                        ? 'Tuyệt vời! Bạn đã trả lời chính xác!'
                        : 'Chưa chính xác rồi — đáp án đúng đã được tô xanh ở trên!'}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Clean metadata + Next harvest count selector */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#4B5E38] tabular-nums">
              <div className="flex items-center gap-2">
                <span>Đã hái {pickedTotal} trái</span>
                <span aria-hidden="true">·</span>
                <span>
                  {remainingCount > 0
                    ? `Còn lại ${remainingCount} trái trên cây`
                    : 'Cây xoài đã được thu hoạch trọn vẹn!'}
                </span>
              </div>

              {remainingCount > 0 && (
                <div className="flex items-center gap-1.5">
                  <label htmlFor="reveal-pick-count" className="text-[#3C5626]">
                    Số trái lượt tới:
                  </label>
                  <input
                    id="reveal-pick-count"
                    type="number"
                    min={1}
                    max={Math.max(1, remainingCount)}
                    value={pickCount}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      if (!Number.isNaN(val)) {
                        onChangePickCount(Math.max(1, Math.min(remainingCount, val)));
                      }
                    }}
                    className="w-16 rounded-lg border-2 border-amber-300 bg-white px-2 py-1 text-center text-xs font-extrabold text-[#5C3D12] tabular-nums focus:border-orange-500 focus:outline-none"
                  />
                  <span className="text-[#3C5626]">trái</span>
                </div>
              )}
            </div>

            {/* Action Buttons: Chọn lại · Kết thúc · Hái tiếp */}
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onUndo}
                className="inline-flex items-center gap-2 rounded-xl border-2 border-amber-300 bg-white px-4 py-2.5 text-sm font-bold text-[#7C3D12] transition-colors hover:bg-amber-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                Chọn lại
              </button>

              <button
                type="button"
                onClick={onFinishSession}
                className="inline-flex items-center gap-2 rounded-xl border-2 border-rose-200 bg-white px-4 py-2.5 text-sm font-bold text-rose-700 transition-colors hover:bg-rose-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Flag className="h-4 w-4" />
                Kết thúc
              </button>

              <button
                type="button"
                onClick={onContinue}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 via-teal-500 to-sky-500 px-8 py-2.5 text-base font-extrabold text-white shadow-md transition-transform hover:brightness-105 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
              >
                {remainingCount > 0 ? `Hái tiếp (${Math.min(pickCount, remainingCount)} trái)` : 'Xem tổng kết'}
                <ArrowRight className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
