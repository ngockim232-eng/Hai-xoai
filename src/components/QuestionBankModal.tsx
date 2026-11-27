import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  Edit3,
  FolderPlus,
  HelpCircle,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { QuestionSet, QuestionType, QuizQuestion } from '../types/game';

export const STORAGE_QUESTION_SETS_KEY = 'xoai_xanh_question_sets_v1';
export const STORAGE_ACTIVE_SET_KEY = 'xoai_xanh_active_question_set_v1';

export const QUESTION_TYPE_META: Record<
  QuestionType,
  { label: string; shortLabel: string; badgeClass: string; desc: string }
> = {
  multiple_choice: {
    label: 'Trắc nghiệm (A/B/C/D)',
    shortLabel: 'Trắc nghiệm',
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-300',
    desc: 'Chọn 1 đáp án đúng trong 4 phương án A, B, C, D',
  },
  true_false: {
    label: 'Đúng / Sai',
    shortLabel: 'Đúng / Sai',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    desc: 'Nhận định Đúng hoặc Sai nhanh gọn trên lớp',
  },
  short_answer: {
    label: 'Tự luận / Trả lời ngắn',
    shortLabel: 'Tự luận',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
    desc: 'Học sinh trả lời miệng, giáo viên bật đáp án gợi ý',
  },
  fill_blank: {
    label: 'Điền vào chỗ trống',
    shortLabel: 'Điền chỗ trống',
    badgeClass: 'bg-fuchsia-100 text-fuchsia-800 border-fuchsia-300',
    desc: 'Điền từ hoặc con số còn thiếu vào chỗ dấu ___',
  },
};

export const DEFAULT_QUESTION_SETS: QuestionSet[] = [
  {
    id: 'set-default-khoa-hoc',
    name: 'Khoa học & Tự nhiên vui',
    createdAt: 1700000000001,
    questions: [
      {
        id: 'q-kh-1',
        type: 'multiple_choice',
        prompt: 'Bộ phận nào của cây xanh thực hiện quá trình quang hợp chủ yếu nhất?',
        options: ['Rễ cây', 'Thân cây', 'Lá cây', 'Hoa và quả'],
        correctIndex: 2,
      },
      {
        id: 'q-kh-2',
        type: 'true_false',
        prompt: 'Quả xoài là loại quả có một hạt lớn ở bên trong đúng hay sai?',
        correctBool: true,
      },
      {
        id: 'q-kh-3',
        type: 'fill_blank',
        prompt: 'Nước sôi ở nhiệt độ ___ độ C trong điều kiện áp suất khí quyển tiêu chuẩn.',
        answerText: '100',
      },
      {
        id: 'q-kh-4',
        type: 'short_answer',
        prompt: 'Hãy kể tên 3 loại trái cây nhiệt đới quen thuộc ở Việt Nam!',
        answerText: 'Ví dụ: Xoài, sầu riêng, chôm chôm, nhãn, vải, thanh long, mít...',
      },
    ],
  },
  {
    id: 'set-default-toan-tieng-viet',
    name: 'Toán & Tiếng Việt nhanh trí',
    createdAt: 1700000000002,
    questions: [
      {
        id: 'q-tv-1',
        type: 'multiple_choice',
        prompt: 'Kết quả của phép tính 15 × 4 + 20 bằng bao nhiêu?',
        options: ['60', '70', '80', '90'],
        correctIndex: 2,
      },
      {
        id: 'q-tv-2',
        type: 'fill_blank',
        prompt: 'Điền từ còn thiếu vào câu tục ngữ: "Ăn quả nhớ kẻ ___ cây".',
        answerText: 'trồng',
      },
      {
        id: 'q-tv-3',
        type: 'true_false',
        prompt: 'Số 2 là số nguyên tố chẵn duy nhất. Nhận định này Đúng hay Sai?',
        correctBool: true,
      },
    ],
  },
];

export function loadSavedQuestionSets(): QuestionSet[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_QUESTION_SETS_KEY);
    if (!raw) return DEFAULT_QUESTION_SETS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as QuestionSet[];
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_QUESTION_SETS;
}

export function loadSavedActiveSetId(sets: QuestionSet[]): string {
  try {
    const saved = window.localStorage.getItem(STORAGE_ACTIVE_SET_KEY);
    if (saved && sets.some((s) => s.id === saved)) return saved;
  } catch {
    // ignore
  }
  return sets[0]?.id ?? '';
}

interface QuestionBankModalProps {
  questionSets: QuestionSet[];
  activeSetId: string;
  onSelectActiveSet: (setId: string) => void;
  onUpdateQuestionSets: (nextSets: QuestionSet[], nextActiveId?: string) => void;
  onClose: () => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export const QuestionBankModal: React.FC<QuestionBankModalProps> = ({
  questionSets,
  activeSetId,
  onSelectActiveSet,
  onUpdateQuestionSets,
  onClose,
}) => {
  const [selectedSetId, setSelectedSetId] = useState<string>(
    activeSetId || questionSets[0]?.id || ''
  );
  const [newSetName, setNewSetName] = useState<string>('');
  const [editingSetId, setEditingSetId] = useState<string | null>(null);
  const [editingSetName, setEditingSetName] = useState<string>('');

  // New question form state
  const [qType, setQType] = useState<QuestionType>('multiple_choice');
  const [prompt, setPrompt] = useState<string>('');
  const [options, setOptions] = useState<[string, string, string, string]>(['', '', '', '']);
  const [correctIndex, setCorrectIndex] = useState<number>(0);
  const [correctBool, setCorrectBool] = useState<boolean>(true);
  const [answerText, setAnswerText] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);

  const selectedSet = useMemo(
    () => questionSets.find((s) => s.id === selectedSetId) || questionSets[0] || null,
    [questionSets, selectedSetId]
  );

  const handleCreateSet = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newSetName.trim();
    if (!trimmed) return;
    const created: QuestionSet = {
      id: `set-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed,
      createdAt: Date.now(),
      questions: [],
    };
    const nextSets = [...questionSets, created];
    onUpdateQuestionSets(nextSets, created.id);
    setSelectedSetId(created.id);
    setNewSetName('');
  };

  const handleStartRename = (setItem: QuestionSet) => {
    setEditingSetId(setItem.id);
    setEditingSetName(setItem.name);
  };

  const handleCommitRename = () => {
    if (!editingSetId) return;
    const trimmed = editingSetName.trim();
    if (trimmed) {
      const nextSets = questionSets.map((s) =>
        s.id === editingSetId ? { ...s, name: trimmed } : s
      );
      onUpdateQuestionSets(nextSets);
    }
    setEditingSetId(null);
    setEditingSetName('');
  };

  const handleDeleteSet = (setId: string) => {
    const remaining = questionSets.filter((s) => s.id !== setId);
    const nextActive =
      activeSetId === setId ? (remaining[0]?.id ?? '') : activeSetId;
    onUpdateQuestionSets(remaining, nextActive);
    if (selectedSetId === setId) {
      setSelectedSetId(remaining[0]?.id ?? '');
    }
  };

  const handleAddQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSet) {
      setFormError('Vui lòng tạo ít nhất 1 bộ câu hỏi trước khi thêm câu.');
      return;
    }
    const cleanPrompt = prompt.trim();
    if (!cleanPrompt) {
      setFormError('Vui lòng nhập nội dung câu hỏi.');
      return;
    }

    let newQuestion: QuizQuestion;
    if (qType === 'multiple_choice') {
      const cleanOpts = options.map((o) => o.trim());
      if (cleanOpts.filter(Boolean).length < 2) {
        setFormError('Câu trắc nghiệm cần nhập ít nhất 2 phương án trả lời.');
        return;
      }
      if (!cleanOpts[correctIndex]) {
        setFormError(`Đáp án đúng (${OPTION_LETTERS[correctIndex]}) đang để trống.`);
        return;
      }
      newQuestion = {
        id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'multiple_choice',
        prompt: cleanPrompt,
        options: cleanOpts,
        correctIndex,
      };
    } else if (qType === 'true_false') {
      newQuestion = {
        id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'true_false',
        prompt: cleanPrompt,
        correctBool,
      };
    } else {
      newQuestion = {
        id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: qType,
        prompt: cleanPrompt,
        answerText: answerText.trim() || undefined,
      };
    }

    const nextSets = questionSets.map((s) =>
      s.id === selectedSet.id ? { ...s, questions: [...s.questions, newQuestion] } : s
    );
    onUpdateQuestionSets(nextSets);
    setPrompt('');
    setOptions(['', '', '', '']);
    setCorrectIndex(0);
    setAnswerText('');
    setFormError(null);
  };

  const handleDeleteQuestion = (questionId: string) => {
    if (!selectedSet) return;
    const nextSets = questionSets.map((s) =>
      s.id === selectedSet.id
        ? { ...s, questions: s.questions.filter((q) => q.id !== questionId) }
        : s
    );
    onUpdateQuestionSets(nextSets);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/48 backdrop-blur-xs p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="question-bank-title"
    >
      <div className="flex h-[min(90vh,760px)] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border-2 border-amber-300 bg-[#FFFDF8] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-amber-200 bg-gradient-to-r from-amber-50 via-lime-50 to-sky-50 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-sm">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="question-bank-title"
                className="font-display text-lg font-extrabold text-[#244D12] sm:text-xl"
              >
                Quản lý Bộ câu hỏi lớp học
              </h2>
              <p className="text-xs font-medium text-[#526242]">
                Tạo nhiều bộ câu hỏi, đặt tên, chọn dạng câu hỏi và xóa câu linh hoạt khi gọi học sinh
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ bộ câu hỏi"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-stone-200 bg-white text-stone-600 transition-colors hover:bg-stone-100 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body: Left Sets Sidebar + Right Questions Workspace */}
        <div className="grid flex-1 min-h-0 grid-cols-1 md:grid-cols-12">
          {/* Left Column: Question Sets */}
          <aside className="flex flex-col border-b border-amber-200/80 bg-[#FAF7EE] p-4 md:col-span-4 md:border-r md:border-b-0 min-h-0">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-amber-900">
                Các bộ câu hỏi ({questionSets.length})
              </span>
            </div>

            {/* Create new Question Set */}
            <form onSubmit={handleCreateSet} className="mb-3 flex gap-1.5">
              <input
                type="text"
                value={newSetName}
                onChange={(e) => setNewSetName(e.target.value)}
                placeholder="Tên bộ câu hỏi mới..."
                className="min-w-0 flex-1 rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs font-semibold text-stone-800 placeholder:text-stone-400 focus:border-emerald-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!newSetName.trim()}
                className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-emerald-700 disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FolderPlus className="h-3.5 w-3.5" />
                Thêm bộ
              </button>
            </form>

            {/* Sets list */}
            <div className="flex-1 space-y-2 overflow-y-auto pr-1">
              {questionSets.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-amber-300 bg-white/70 p-4 text-center text-xs font-medium text-stone-500">
                  Chưa có bộ câu hỏi nào. Hãy nhập tên ở trên để tạo bộ đầu tiên!
                </div>
              ) : (
                questionSets.map((setItem) => {
                  const isSelected = selectedSet?.id === setItem.id;
                  const isActive = activeSetId === setItem.id;
                  const isEditing = editingSetId === setItem.id;

                  return (
                    <div
                      key={setItem.id}
                      onClick={() => setSelectedSetId(setItem.id)}
                      className={`group rounded-2xl border p-3 transition-all cursor-pointer ${
                        isSelected
                          ? 'border-emerald-500 bg-white shadow-sm ring-2 ring-emerald-200/70'
                          : 'border-amber-200/80 bg-white/75 hover:border-amber-300 hover:bg-white'
                      }`}
                    >
                      {isEditing ? (
                        <div
                          className="flex items-center gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="text"
                            value={editingSetName}
                            onChange={(e) => setEditingSetName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleCommitRename();
                              if (e.key === 'Escape') setEditingSetId(null);
                            }}
                            autoFocus
                            className="min-w-0 flex-1 rounded-lg border border-emerald-400 px-2 py-1 text-xs font-bold text-stone-800 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={handleCommitRename}
                            className="rounded-lg bg-emerald-600 p-1.5 text-white hover:bg-emerald-700 cursor-pointer"
                            title="Lưu tên mới"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-extrabold text-[#1E3510]">
                              {setItem.name}
                            </p>
                            <p className="mt-0.5 text-xs font-medium text-stone-500 tabular-nums">
                              {setItem.questions.length} câu hỏi
                            </p>
                          </div>

                          <div
                            className="flex items-center gap-1 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => handleStartRename(setItem)}
                              title="Đổi tên bộ câu hỏi"
                              className="rounded-lg p-1.5 text-stone-500 transition-colors hover:bg-amber-100 hover:text-amber-800 cursor-pointer"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSet(setItem.id)}
                              title="Xóa bộ câu hỏi này"
                              className="rounded-lg p-1.5 text-stone-400 transition-colors hover:bg-rose-100 hover:text-rose-700 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      )}

                      <div
                        className="mt-2.5 flex items-center justify-between gap-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {isActive ? (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Đang dùng trên lớp
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              onSelectActiveSet(setItem.id);
                              setSelectedSetId(setItem.id);
                            }}
                            className="rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 transition-colors hover:bg-emerald-600 hover:text-white cursor-pointer"
                          >
                            Chọn dùng bộ này
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </aside>

          {/* Right Column: Add Question Form + Question List */}
          <section className="flex flex-1 flex-col overflow-y-auto p-4 sm:p-5 md:col-span-8">
            {!selectedSet ? (
              <div className="flex flex-1 flex-col items-center justify-center text-center text-stone-500">
                <HelpCircle className="mb-2 h-10 w-10 text-amber-400" />
                <p className="text-sm font-bold text-stone-700">
                  Hãy tạo một bộ câu hỏi ở cột bên trái để bắt đầu thêm câu hỏi!
                </p>
              </div>
            ) : (
              <>
                {/* Add New Question Card */}
                <form
                  onSubmit={handleAddQuestion}
                  className="mb-5 rounded-2xl border-2 border-lime-200 bg-gradient-to-br from-lime-50/75 via-white to-amber-50/60 p-4 shadow-xs"
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-extrabold text-[#244D12]">
                      Thêm câu hỏi vào bộ: <span className="text-orange-600">{selectedSet.name}</span>
                    </h3>
                  </div>

                  {/* Question Type Selector */}
                  <div className="mb-3">
                    <label className="mb-1.5 block text-xs font-bold text-stone-600">
                      Dạng câu hỏi:
                    </label>
                    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                      {(Object.keys(QUESTION_TYPE_META) as QuestionType[]).map((typeKey) => {
                        const meta = QUESTION_TYPE_META[typeKey];
                        const active = qType === typeKey;
                        return (
                          <button
                            key={typeKey}
                            type="button"
                            onClick={() => {
                              setQType(typeKey);
                              setFormError(null);
                            }}
                            className={`rounded-xl border px-2.5 py-2 text-xs font-bold transition-all cursor-pointer ${
                              active
                                ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs'
                                : 'border-stone-200 bg-white text-stone-700 hover:border-emerald-300 hover:bg-emerald-50/60'
                            }`}
                          >
                            {meta.shortLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Question Prompt */}
                  <div className="mb-3">
                    <label className="mb-1 block text-xs font-bold text-stone-600">
                      Nội dung câu hỏi:
                    </label>
                    <textarea
                      rows={2}
                      value={prompt}
                      onChange={(e) => {
                        setPrompt(e.target.value);
                        setFormError(null);
                      }}
                      placeholder={
                        qType === 'fill_blank'
                          ? 'Ví dụ: Thủ đô của nước Việt Nam là ___.'
                          : 'Nhập nội dung câu hỏi cho học sinh...'
                      }
                      className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm font-medium text-stone-800 placeholder:text-stone-400 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>

                  {/* Dynamic Answer Editor by Question Type */}
                  {qType === 'multiple_choice' && (
                    <div className="mb-3 space-y-2">
                      <label className="block text-xs font-bold text-stone-600">
                        Các phương án trả lời (chọn chữ cái là đáp án đúng):
                      </label>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {OPTION_LETTERS.map((letter, idx) => {
                          const isCorrect = correctIndex === idx;
                          return (
                            <div
                              key={letter}
                              className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 ${
                                isCorrect
                                  ? 'border-emerald-500 bg-emerald-50/80'
                                  : 'border-stone-200 bg-white'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => setCorrectIndex(idx)}
                                title={`Đặt ${letter} làm đáp án đúng`}
                                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                                  isCorrect
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-stone-100 text-stone-600 hover:bg-emerald-100'
                                }`}
                              >
                                {letter}
                              </button>
                              <input
                                type="text"
                                value={options[idx]}
                                onChange={(e) => {
                                  const next = [...options] as [string, string, string, string];
                                  next[idx] = e.target.value;
                                  setOptions(next);
                                  setFormError(null);
                                }}
                                placeholder={`Phương án ${letter}...`}
                                className="min-w-0 flex-1 bg-transparent text-xs font-semibold text-stone-800 placeholder:text-stone-400 focus:outline-none"
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {qType === 'true_false' && (
                    <div className="mb-3 flex items-center gap-3">
                      <span className="text-xs font-bold text-stone-600">Đáp án đúng:</span>
                      <div className="inline-flex rounded-xl border border-stone-200 bg-white p-1">
                        <button
                          type="button"
                          onClick={() => setCorrectBool(true)}
                          className={`rounded-lg px-4 py-1.5 text-xs font-extrabold transition-colors cursor-pointer ${
                            correctBool
                              ? 'bg-emerald-600 text-white'
                              : 'text-stone-600 hover:bg-stone-100'
                          }`}
                        >
                          Đúng
                        </button>
                        <button
                          type="button"
                          onClick={() => setCorrectBool(false)}
                          className={`rounded-lg px-4 py-1.5 text-xs font-extrabold transition-colors cursor-pointer ${
                            !correctBool
                              ? 'bg-rose-600 text-white'
                              : 'text-stone-600 hover:bg-stone-100'
                          }`}
                        >
                          Sai
                        </button>
                      </div>
                    </div>
                  )}

                  {(qType === 'short_answer' || qType === 'fill_blank') && (
                    <div className="mb-3">
                      <label className="mb-1 block text-xs font-bold text-stone-600">
                        {qType === 'fill_blank'
                          ? 'Từ / số điền đúng:'
                          : 'Đáp án gợi ý (không bắt buộc):'}
                      </label>
                      <input
                        type="text"
                        value={answerText}
                        onChange={(e) => setAnswerText(e.target.value)}
                        placeholder={
                          qType === 'fill_blank'
                            ? 'Nhập từ hoặc con số đúng...'
                            : 'Nhập gợi ý đáp án để đối chiếu sau khi học sinh trả lời...'
                        }
                        className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-800 placeholder:text-stone-400 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  )}

                  {formError && (
                    <p className="mb-2.5 text-xs font-bold text-rose-600">{formError}</p>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2 text-xs font-extrabold text-white shadow-sm transition-transform hover:from-emerald-700 hover:to-teal-700 active:scale-[0.98] cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                      Thêm câu hỏi
                    </button>
                  </div>
                </form>

                {/* Questions List inside selected set */}
                <div>
                  <div className="mb-2.5 flex items-center justify-between">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-stone-600">
                      Danh sách câu hỏi ({selectedSet.questions.length} câu)
                    </h4>
                  </div>

                  {selectedSet.questions.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-stone-300 bg-stone-50/70 p-6 text-center text-xs font-semibold text-stone-500">
                      Bộ câu hỏi này chưa có câu nào. Điền biểu mẫu phía trên để thêm câu mới!
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {selectedSet.questions.map((q, idx) => {
                        const meta = QUESTION_TYPE_META[q.type];
                        return (
                          <div
                            key={q.id}
                            className="flex items-start justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-3.5 shadow-2xs transition-colors hover:border-amber-300"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="mb-1.5 flex flex-wrap items-center gap-2">
                                <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-lg bg-amber-100 px-1.5 text-xs font-extrabold text-amber-900 tabular-nums">
                                  Câu {idx + 1}
                                </span>
                                <span
                                  className={`inline-flex items-center rounded-lg border px-2 py-0.5 text-[11px] font-bold ${meta.badgeClass}`}
                                >
                                  {meta.shortLabel}
                                </span>
                              </div>
                              <p className="text-sm font-bold text-stone-800">{q.prompt}</p>

                              {q.type === 'multiple_choice' && q.options && (
                                <div className="mt-2 grid grid-cols-1 gap-1 sm:grid-cols-2">
                                  {q.options.map((opt, oIdx) =>
                                    opt ? (
                                      <div
                                        key={oIdx}
                                        className={`rounded-lg px-2 py-1 text-xs font-semibold ${
                                          q.correctIndex === oIdx
                                            ? 'bg-emerald-100 text-emerald-900 font-bold'
                                            : 'bg-stone-50 text-stone-600'
                                        }`}
                                      >
                                        {OPTION_LETTERS[oIdx]}. {opt}
                                        {q.correctIndex === oIdx ? ' ✓' : ''}
                                      </div>
                                    ) : null
                                  )}
                                </div>
                              )}

                              {q.type === 'true_false' && (
                                <p className="mt-1.5 text-xs font-bold text-emerald-700">
                                  Đáp án: {q.correctBool ? 'Đúng' : 'Sai'}
                                </p>
                              )}

                              {(q.type === 'short_answer' || q.type === 'fill_blank') &&
                                q.answerText && (
                                  <p className="mt-1.5 text-xs font-semibold text-emerald-800">
                                    Đáp án gợi ý: <span className="font-bold">{q.answerText}</span>
                                  </p>
                                )}
                            </div>

                            <button
                              type="button"
                              onClick={() => handleDeleteQuestion(q.id)}
                              title="Xóa câu hỏi này"
                              className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-700 transition-colors hover:bg-rose-600 hover:text-white shrink-0 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Xóa câu
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}
          </section>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-amber-200 bg-[#FAF7EE] px-5 py-3">
          <p className="text-xs font-semibold text-[#4B5E38]">
            Bộ đang dùng khi gọi tên:{' '}
            <span className="font-extrabold text-emerald-700">
              {questionSets.find((s) => s.id === activeSetId)?.name || 'Chưa chọn'}
            </span>
          </p>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-emerald-600 px-5 py-2 text-xs font-extrabold text-white shadow-xs transition-colors hover:bg-emerald-700 cursor-pointer"
          >
            Xong
          </button>
        </div>
      </div>
    </div>
  );
};
