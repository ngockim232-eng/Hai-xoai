import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Image as ImageIcon,
  Music,
  Play,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Trees,
  Upload,
  User,
  UserCheck,
  Users,
  UserX,
  X,
} from 'lucide-react';
import { ClassGroup, CustomMedia } from '../types/game';
import { getPresetStudentList, parseStudentText } from '../utils/random';

export type StudentModalTab = 'students' | 'attendance' | 'media';

interface StudentListModalProps {
  isOpen: boolean;
  initialTab?: StudentModalTab;
  classes: ClassGroup[];
  activeClassId: string;
  currentStudents: string[];
  hasPickedInCurrentRound: boolean;
  customMedia: CustomMedia;
  onClose: () => void;
  onSelectClass: (classId: string) => void;
  onSaveClassStudents: (classId: string, className: string, students: string[]) => void;
  onUpdateAbsentStudents: (classId: string, absentStudents: string[]) => void;
  onCreateClass: (className: string, students: string[]) => void;
  onDeleteClass: (classId: string) => void;
  onUpdateCustomMedia: (media: CustomMedia) => void;
}

export const StudentListModal: React.FC<StudentListModalProps> = ({
  isOpen,
  initialTab = 'students',
  classes,
  activeClassId,
  currentStudents,
  hasPickedInCurrentRound,
  customMedia,
  onClose,
  onSelectClass,
  onSaveClassStudents,
  onUpdateAbsentStudents,
  onCreateClass,
  onDeleteClass,
  onUpdateCustomMedia,
}) => {
  const [activeTab, setActiveTab] = useState<StudentModalTab>(initialTab);
  const [editingClassId, setEditingClassId] = useState<string>(activeClassId);
  const [classNameDraft, setClassNameDraft] = useState<string>('');
  const [draftText, setDraftText] = useState<string>(() => currentStudents.join('\n'));
  const [absentDraft, setAbsentDraft] = useState<string[]>([]);
  const [attendanceQuery, setAttendanceQuery] = useState<string>('');
  const [newClassName, setNewClassName] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      const target = classes.find((c) => c.id === activeClassId) || classes[0];
      if (target) {
        setEditingClassId(target.id);
        setClassNameDraft(target.name);
        setDraftText(target.students.join('\n'));
        setAbsentDraft(target.absentStudents ?? []);
      } else {
        setDraftText(currentStudents.join('\n'));
        setAbsentDraft([]);
      }
      setAttendanceQuery('');
      setNewClassName('');
      setErrorMsg(null);
      setMediaNotice(null);
    }
  }, [isOpen, initialTab, activeClassId, classes, currentStudents]);

  const bgInputRef = useRef<HTMLInputElement>(null);
  const boyAvatarRef = useRef<HTMLInputElement>(null);
  const girlAvatarRef = useRef<HTMLInputElement>(null);
  const pluckAudioRef = useRef<HTMLInputElement>(null);
  const celebrateAudioRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const editingClass = classes.find((c) => c.id === editingClassId) || classes[0];
  const editingStudents = editingClass?.students ?? currentStudents;
  const parsed = parseStudentText(draftText);
  const listChanged =
    parsed.students.length !== editingStudents.length ||
    parsed.students.some((name, idx) => name !== editingStudents[idx]);

  const absentDraftSet = new Set(absentDraft);
  const presentCount = editingStudents.filter((name) => !absentDraftSet.has(name)).length;
  const absentCount = editingStudents.length - presentCount;
  const filteredAttendanceStudents = editingStudents
    .map((name, index) => ({ name, index }))
    .filter(({ name }) =>
      attendanceQuery.trim()
        ? name.toLowerCase().includes(attendanceQuery.trim().toLowerCase())
        : true
    );

  const handleSwitchEditingClass = (nextId: string) => {
    const found = classes.find((c) => c.id === nextId);
    if (!found) return;
    setEditingClassId(found.id);
    setClassNameDraft(found.name);
    setDraftText(found.students.join('\n'));
    setAbsentDraft(found.absentStudents ?? []);
    setAttendanceQuery('');
    setErrorMsg(null);
    onSelectClass(found.id);
  };

  const handleToggleStudentAbsent = (studentName: string) => {
    setErrorMsg(null);
    setAbsentDraft((prev) =>
      prev.includes(studentName)
        ? prev.filter((n) => n !== studentName)
        : [...prev, studentName]
    );
  };

  const handleSaveAttendance = () => {
    if (!editingClass) return;
    const validSet = new Set(editingClass.students);
    const cleanedAbsent = absentDraft.filter((name) => validSet.has(name));
    if (editingClass.students.length > 0 && cleanedAbsent.length >= editingClass.students.length) {
      setErrorMsg('Cần có ít nhất 1 học sinh có mặt để hiển thị trên cây xoài.');
      return;
    }
    setErrorMsg(null);
    onUpdateAbsentStudents(editingClass.id, cleanedAbsent);
    onClose();
  };

  const handleAddClass = () => {
    const cleanName = newClassName.trim();
    if (!cleanName) {
      setErrorMsg('Vui lòng nhập tên lớp mới (ví dụ: Lớp 7A).');
      return;
    }
    const starterStudents = getPresetStudentList(25);
    onCreateClass(cleanName, starterStudents);
    setNewClassName('');
    setErrorMsg(null);
  };

  const handleSaveAndBuildTree = () => {
    const cleanClassName = classNameDraft.trim() || editingClass?.name || 'Lớp mặc định';
    if (parsed.students.length === 0) {
      setErrorMsg('Vui lòng nhập ít nhất 1 tên học sinh để lưu danh sách lớp.');
      return;
    }
    if (parsed.students.length > 65) {
      setErrorMsg('Để quả xoài rõ đẹp trên máy chiếu, vui lòng nhập tối đa 65 học sinh mỗi vòng.');
      return;
    }
    setErrorMsg(null);
    onSaveClassStudents(editingClass?.id ?? activeClassId, cleanClassName, parsed.students);
    onClose();
  };

  const handleFileUpload = (
    file: File | undefined,
    kind: 'bg' | 'boy' | 'girl' | 'pluck' | 'celebrate'
  ) => {
    if (!file) return;
    const maxBytes = kind === 'bg' ? 3.5 * 1024 * 1024 : 2.5 * 1024 * 1024;
    if (file.size > maxBytes) {
      setMediaNotice('Tệp hơi lớn (tối đa 3MB cho ảnh nền, 2.5MB cho nhân vật/âm thanh). Vui lòng chọn tệp nhẹ hơn.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : null;
      if (!result) return;
      setMediaNotice(null);
      if (kind === 'bg') {
        onUpdateCustomMedia({ ...customMedia, backgroundDataUrl: result });
      } else if (kind === 'boy') {
        onUpdateCustomMedia({ ...customMedia, boyAvatarDataUrl: result });
      } else if (kind === 'girl') {
        onUpdateCustomMedia({ ...customMedia, girlAvatarDataUrl: result });
      } else if (kind === 'pluck') {
        onUpdateCustomMedia({ ...customMedia, pluckSoundDataUrl: result });
      } else {
        onUpdateCustomMedia({ ...customMedia, celebrateSoundDataUrl: result });
      }
    };
    reader.readAsDataURL(file);
  };

  const previewAudio = (url: string | null) => {
    if (!url) return;
    const audio = new Audio(url);
    audio.volume = 0.85;
    audio.play().catch(() => {});
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="student-modal-title"
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-lime-200 bg-[#FFFDF7] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-lime-200/80 px-6 py-4">
          <h2 id="student-modal-title" className="font-display text-2xl font-bold text-[#254A15]">
            Quản lý lớp học & Tùy chỉnh nhân vật
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ"
            className="rounded-lg p-2 text-[#5B4729] transition-colors hover:bg-lime-100 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Segmented Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-lime-100 bg-lime-50/70 px-6 py-2.5">
          <button
            type="button"
            onClick={() => {
              setActiveTab('students');
              setErrorMsg(null);
            }}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'students'
                ? 'bg-white text-[#204212] shadow-sm border border-lime-200'
                : 'text-[#5A6748] hover:text-[#204212]'
            }`}
          >
            <Users className="h-4 w-4" />
            Danh sách học sinh ({classes.length} lớp)
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('attendance');
              setErrorMsg(null);
            }}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'attendance'
                ? 'bg-white text-[#204212] shadow-sm border border-lime-200'
                : 'text-[#5A6748] hover:text-[#204212]'
            }`}
          >
            <UserCheck className="h-4 w-4 text-emerald-600" />
            Điểm danh
            {absentCount > 0 && (
              <span className="rounded-md bg-rose-100 px-1.5 py-0.5 text-[11px] font-extrabold text-rose-700 tabular-nums">
                Vắng {absentCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('media');
              setErrorMsg(null);
            }}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'media'
                ? 'bg-white text-[#204212] shadow-sm border border-lime-200'
                : 'text-[#5A6748] hover:text-[#204212]'
            }`}
          >
            <ImageIcon className="h-4 w-4" />
            Ảnh nhân vật, Nền & Âm thanh
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {activeTab === 'attendance' ? (
            <div className="space-y-4">
              {/* Class switcher */}
              <div className="rounded-xl border border-lime-200 bg-lime-50/60 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-extrabold text-[#2E481B]">Lớp điểm danh:</span>
                  {classes.map((cls) => {
                    const clsAbsent = (cls.absentStudents ?? []).filter((n) =>
                      cls.students.includes(n)
                    ).length;
                    return (
                      <button
                        key={cls.id}
                        type="button"
                        onClick={() => handleSwitchEditingClass(cls.id)}
                        className={`rounded-lg px-3 py-1 text-xs font-bold transition-colors cursor-pointer ${
                          editingClass?.id === cls.id
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'border border-lime-300 bg-white text-[#2E481B] hover:bg-lime-100'
                        }`}
                      >
                        {cls.name} ({cls.students.length - clsAbsent}/{cls.students.length})
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs font-medium text-[#4D6139]">
                  Nhấn vào tên học sinh để đánh dấu <strong className="text-rose-700">Vắng mặt</strong>. Học sinh vắng sẽ tự động không xuất hiện trên cây xoài!
                </p>
              </div>

              {/* Attendance Stats & Actions */}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold tabular-nums">
                  <span className="rounded-lg bg-emerald-100 px-2.5 py-1 text-emerald-800">
                    Có mặt trên cây: {presentCount}
                  </span>
                  <span className="rounded-lg bg-rose-100 px-2.5 py-1 text-rose-700">
                    Vắng mặt (ẩn): {absentCount}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
                    <input
                      type="text"
                      value={attendanceQuery}
                      onChange={(e) => setAttendanceQuery(e.target.value)}
                      placeholder="Tìm tên học sinh..."
                      className="w-44 rounded-lg border border-lime-300 bg-white py-1.5 pr-2.5 pl-8 text-xs font-semibold text-stone-800 placeholder:text-stone-400 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                  {absentCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setAbsentDraft([]);
                        setErrorMsg(null);
                      }}
                      className="rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap cursor-pointer"
                    >
                      Tất cả có mặt
                    </button>
                  )}
                </div>
              </div>

              {errorMsg && (
                <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                  {errorMsg}
                </p>
              )}

              {/* Student Attendance Grid */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {filteredAttendanceStudents.map(({ name, index }) => {
                  const isAbsent = absentDraftSet.has(name);
                  return (
                    <button
                      key={`${name}-${index}`}
                      type="button"
                      onClick={() => handleToggleStudentAbsent(name)}
                      className={`flex items-center justify-between gap-2 rounded-xl border-2 px-3 py-2.5 text-left transition-all cursor-pointer ${
                        isAbsent
                          ? 'border-rose-300 bg-rose-50/90 text-rose-900'
                          : 'border-lime-200 bg-white text-[#1E3510] hover:border-emerald-400 hover:bg-emerald-50/40'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[11px] font-extrabold tabular-nums ${
                            isAbsent
                              ? 'bg-rose-200/80 text-rose-800'
                              : 'bg-lime-100 text-[#2E5218]'
                          }`}
                        >
                          {index + 1}
                        </span>
                        <span
                          className={`truncate text-sm font-bold ${
                            isAbsent ? 'line-through opacity-75' : ''
                          }`}
                        >
                          {name}
                        </span>
                      </div>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-extrabold ${
                          isAbsent
                            ? 'bg-rose-600 text-white'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {isAbsent ? (
                          <>
                            <UserX className="h-3 w-3" />
                            Vắng
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="h-3 w-3" />
                            Có mặt
                          </>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : activeTab === 'students' ? (
            <div className="space-y-4">
              {/* Multi-class selector & add new class */}
              <div className="rounded-xl border border-lime-200 bg-lime-50/60 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-extrabold text-[#2E481B]">Chọn lớp:</span>
                  {classes.map((cls) => (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() => handleSwitchEditingClass(cls.id)}
                      className={`rounded-lg px-3 py-1 text-xs font-bold transition-colors cursor-pointer ${
                        editingClass?.id === cls.id
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'border border-lime-300 bg-white text-[#2E481B] hover:bg-lime-100'
                      }`}
                    >
                      {cls.name} ({cls.students.length})
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={newClassName}
                    onChange={(e) => setNewClassName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddClass();
                      }
                    }}
                    placeholder="Tên lớp mới (VD: Lớp 7A)..."
                    className="min-w-0 flex-1 rounded-lg border border-lime-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#1F2D16] placeholder:text-stone-400 focus:border-emerald-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddClass}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Thêm lớp
                  </button>
                </div>
              </div>

              {/* Active class name editor + delete class */}
              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="class-name-input" className="text-xs font-bold text-[#2E3C20]">
                  Tên lớp đang chỉnh:
                </label>
                <input
                  id="class-name-input"
                  type="text"
                  value={classNameDraft}
                  onChange={(e) => setClassNameDraft(e.target.value)}
                  className="w-44 rounded-lg border border-lime-300 bg-white px-2.5 py-1.5 text-xs font-bold text-[#1F2D16] focus:border-emerald-500 focus:outline-none"
                />
                {classes.length > 1 && editingClass && (
                  <button
                    type="button"
                    onClick={() => onDeleteClass(editingClass.id)}
                    className="ml-auto inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Xóa lớp này
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="student-textarea" className="text-sm font-semibold text-[#2E3C20]">
                  Nhập tên từng học sinh (mỗi dòng 1 học sinh):
                </label>
                <div className="flex items-center gap-2 text-xs font-medium text-[#526542] tabular-nums">
                  <span>Hợp lệ: {parsed.students.length} học sinh</span>
                  <span aria-hidden="true">·</span>
                  <span>Tạo đúng {parsed.students.length} quả xoài</span>
                </div>
              </div>

              <textarea
                id="student-textarea"
                rows={9}
                value={draftText}
                onChange={(e) => {
                  setDraftText(e.target.value);
                  setErrorMsg(null);
                }}
                placeholder={'Nguyễn Minh Anh\nTrần Hoàng Bảo\nLê Thảo Chi\n...'}
                className="w-full rounded-xl border border-lime-300 bg-white p-3.5 text-sm leading-relaxed text-[#1F2D16] focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
              />

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-[#5E6D4E]">Mẫu nhanh:</span>
                {[20, 30, 35, 45].map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => {
                      setDraftText(getPresetStudentList(count).join('\n'));
                      setErrorMsg(null);
                    }}
                    className="rounded-lg border border-lime-200 bg-lime-50 px-3 py-1.5 text-xs font-semibold text-[#2E5218] transition-colors hover:bg-lime-100 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Lớp {count} HS
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setDraftText('');
                    setErrorMsg(null);
                  }}
                  className="ml-auto rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-600 transition-colors hover:bg-stone-100 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Xóa trống
                </button>
              </div>

              {parsed.duplicatesRemoved > 0 && (
                <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                  Hệ thống tự động loại bỏ {parsed.duplicatesRemoved} dòng trùng tên để đảm bảo mỗi quả xoài tương ứng duy nhất một học sinh.
                </p>
              )}

              {hasPickedInCurrentRound && listChanged && (
                <p className="rounded-xl border border-orange-200 bg-orange-50 px-3.5 py-2.5 text-xs font-medium text-orange-900">
                  Danh sách lớp đã thay đổi. Nhấn “Lưu & Áp dụng” sẽ tạo lại vòng chơi mới để không sai lệch tên và quả xoài.
                </p>
              )}

              {errorMsg && (
                <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                  {errorMsg}
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-[#545F46]">
                Hỗ trợ tải ảnh hai nhân vật, hình nền khu vườn và âm thanh riêng. Ảnh tĩnh sẽ được gắn chuyển động đồng bộ cùng tay chân nhân vật.
              </p>

              {mediaNotice && (
                <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                  {mediaNotice}
                </p>
              )}

              {/* Custom Character Avatars */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {/* Harvester Avatar */}
                <div className="rounded-xl border border-lime-200 bg-white p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <User className="h-4 w-4 text-blue-600" />
                      <h3 className="text-sm font-bold text-[#254A15]">Ảnh nhân vật cầm sào</h3>
                    </div>
                    {customMedia.boyAvatarDataUrl && (
                      <button
                        type="button"
                        onClick={() => onUpdateCustomMedia({ ...customMedia, boyAvatarDataUrl: null })}
                        className="text-xs font-semibold text-stone-500 hover:text-stone-800 cursor-pointer"
                      >
                        Mặc định
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    {customMedia.boyAvatarDataUrl ? (
                      <img
                        src={customMedia.boyAvatarDataUrl}
                        alt="Ảnh nhân vật cầm sào tùy chỉnh"
                        referrerPolicy="no-referrer"
                        className="h-12 w-12 rounded-full object-cover border-2 border-blue-400"
                      />
                    ) : (
                      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-xs font-bold text-blue-700 border border-blue-200">
                        Chibi
                      </div>
                    )}
                    <input
                      ref={boyAvatarRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleFileUpload(e.target.files?.[0], 'boy')}
                    />
                    <button
                      type="button"
                      onClick={() => boyAvatarRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Tải ảnh nhân vật 1
                    </button>
                  </div>
                </div>

                {/* Basket Holder Avatar */}
                <div className="rounded-xl border border-lime-200 bg-white p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <User className="h-4 w-4 text-rose-600" />
                      <h3 className="text-sm font-bold text-[#254A15]">Ảnh nhân vật cầm giỏ</h3>
                    </div>
                    {customMedia.girlAvatarDataUrl && (
                      <button
                        type="button"
                        onClick={() => onUpdateCustomMedia({ ...customMedia, girlAvatarDataUrl: null })}
                        className="text-xs font-semibold text-stone-500 hover:text-stone-800 cursor-pointer"
                      >
                        Mặc định
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    {customMedia.girlAvatarDataUrl ? (
                      <img
                        src={customMedia.girlAvatarDataUrl}
                        alt="Ảnh nhân vật cầm giỏ tùy chỉnh"
                        referrerPolicy="no-referrer"
                        className="h-12 w-12 rounded-full object-cover border-2 border-rose-400"
                      />
                    ) : (
                      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-xs font-bold text-rose-700 border border-rose-200">
                        Chibi
                      </div>
                    )}
                    <input
                      ref={girlAvatarRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleFileUpload(e.target.files?.[0], 'girl')}
                    />
                    <button
                      type="button"
                      onClick={() => girlAvatarRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Tải ảnh nhân vật 2
                    </button>
                  </div>
                </div>
              </div>

              {/* Background Image Upload */}
              <div className="rounded-xl border border-lime-200 bg-white p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-[#254A15]">Hình nền vườn xoài (16:9)</h3>
                    <p className="text-xs text-[#647056]">
                      {customMedia.backgroundDataUrl
                        ? 'Đang dùng ảnh nền do giáo viên tải lên.'
                        : 'Đang dùng nền vườn xoài hoạt hình 3D mặc định.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      ref={bgInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleFileUpload(e.target.files?.[0], 'bg')}
                    />
                    <button
                      type="button"
                      onClick={() => bgInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Tải ảnh nền
                    </button>
                    {customMedia.backgroundDataUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateCustomMedia({ ...customMedia, backgroundDataUrl: null })
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-100 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Mặc định
                      </button>
                    )}
                  </div>
                </div>
                {customMedia.backgroundDataUrl && (
                  <img
                    src={customMedia.backgroundDataUrl}
                    alt="Xem trước ảnh nền tùy chỉnh"
                    referrerPolicy="no-referrer"
                    className="h-28 w-full rounded-lg object-cover border border-lime-100"
                  />
                )}
              </div>

              {/* Audio Uploads */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-lime-200 bg-white p-3.5 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Music className="h-4 w-4 text-orange-600" />
                    <h3 className="text-sm font-bold text-[#254A15]">Âm thanh hái quả</h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={pluckAudioRef}
                      type="file"
                      accept="audio/*"
                      className="hidden"
                      onChange={(e) => handleFileUpload(e.target.files?.[0], 'pluck')}
                    />
                    <button
                      type="button"
                      onClick={() => pluckAudioRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-[#5C3D12] hover:bg-amber-100 cursor-pointer"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Tải âm thanh
                    </button>
                    {customMedia.pluckSoundDataUrl && (
                      <>
                        <button
                          type="button"
                          onClick={() => previewAudio(customMedia.pluckSoundDataUrl)}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 cursor-pointer"
                        >
                          <Play className="h-3.5 w-3.5" />
                          Nghe
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateCustomMedia({ ...customMedia, pluckSoundDataUrl: null })
                          }
                          className="text-xs font-semibold text-stone-500 hover:text-stone-800 cursor-pointer"
                        >
                          Xóa
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-lime-200 bg-white p-3.5 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Music className="h-4 w-4 text-emerald-600" />
                    <h3 className="text-sm font-bold text-[#254A15]">Nhạc chúc mừng</h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={celebrateAudioRef}
                      type="file"
                      accept="audio/*"
                      className="hidden"
                      onChange={(e) => handleFileUpload(e.target.files?.[0], 'celebrate')}
                    />
                    <button
                      type="button"
                      onClick={() => celebrateAudioRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-[#5C3D12] hover:bg-amber-100 cursor-pointer"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Tải nhạc
                    </button>
                    {customMedia.celebrateSoundDataUrl && (
                      <>
                        <button
                          type="button"
                          onClick={() => previewAudio(customMedia.celebrateSoundDataUrl)}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 cursor-pointer"
                        >
                          <Play className="h-3.5 w-3.5" />
                          Nghe
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateCustomMedia({ ...customMedia, celebrateSoundDataUrl: null })
                          }
                          className="text-xs font-semibold text-stone-500 hover:text-stone-800 cursor-pointer"
                        >
                          Xóa
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 border-t border-lime-200/80 bg-lime-50/50 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-700 hover:bg-stone-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Đóng
          </button>
          {activeTab === 'attendance' && (
            <button
              type="button"
              onClick={handleSaveAttendance}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-b from-emerald-500 to-emerald-600 px-6 py-2.5 text-sm font-bold text-white shadow-sm hover:from-emerald-600 hover:to-emerald-700 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserCheck className="h-4 w-4" />
              Lưu điểm danh ({presentCount} HS lên cây)
            </button>
          )}
          {activeTab === 'students' && (
            <button
              type="button"
              onClick={handleSaveAndBuildTree}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-b from-emerald-500 to-emerald-600 px-6 py-2.5 text-sm font-bold text-white shadow-sm hover:from-emerald-600 hover:to-emerald-700 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trees className="h-4 w-4" />
              Lưu danh sách lớp ({parsed.students.length} HS)
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
