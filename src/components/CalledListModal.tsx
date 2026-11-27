import React from 'react';
import { X } from 'lucide-react';
import { CalledRecord } from '../types/game';

interface CalledListModalProps {
  isOpen: boolean;
  calledRecords: CalledRecord[];
  totalStudents: number;
  onClose: () => void;
}

export const CalledListModal: React.FC<CalledListModalProps> = ({
  isOpen,
  calledRecords,
  totalStudents,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="called-list-title"
    >
      <div className="flex max-h-[80vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-amber-200 bg-[#FFFDF7] shadow-2xl">
        <div className="flex items-center justify-between border-b border-amber-200/80 px-6 py-4">
          <div>
            <h2 id="called-list-title" className="font-display text-2xl font-bold text-[#2D471B]">
              Danh sách học sinh đã được gọi
            </h2>
            <p className="text-xs font-medium text-[#6B5A3E] tabular-nums">
              Đã hái {calledRecords.length} / {totalStudents} quả xoài
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng danh sách"
            className="rounded-lg p-2 text-[#5B4729] hover:bg-amber-100 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4">
          {calledRecords.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#7A6B52]">
              Chưa có học sinh nào được gọi trong vòng này. Hãy nhấn vào một quả xoài trên cây!
            </p>
          ) : (
            <ol className="divide-y divide-amber-100">
              {calledRecords.map((rec) => (
                <li key={rec.mangoId} className="flex items-center justify-between py-2.5 text-sm">
                  <div className="flex items-center gap-3">
                    <span className="w-7 text-right font-semibold text-amber-700 tabular-nums">
                      {rec.order}.
                    </span>
                    <span className="font-semibold text-[#233319]">{rec.studentName}</span>
                  </div>
                  <span className="text-xs text-[#7D6E55] tabular-nums">
                    Quả #{rec.order}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>

        <div className="flex justify-end border-t border-amber-200/80 bg-amber-50/50 px-6 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 cursor-pointer"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
