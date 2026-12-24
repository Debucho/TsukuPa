import React from "react";
import { ExternalLink, X } from "lucide-react";
import { sitePath } from "../../sharing/site-path.js";

interface SlideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SlideModal: React.FC<SlideModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/85 backdrop-blur-md p-4">
      <div className="relative w-full max-w-[1320px] h-[85vh] bg-[#0d1117] rounded-2xl border border-slate-700 shadow-2xl flex flex-col overflow-hidden">
        {/* モーダルヘッダー */}
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 sm:px-6 py-3 bg-[#112274] text-white border-b border-blue-500/40">
          <h3 className="text-sm font-bold">ツクパのしくみ（くわしい人向けのスライド）</h3>

          <div className="flex items-center gap-3">
            <a
              href={sitePath("slides.html")}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 whitespace-nowrap text-xs text-blue-200 hover:text-white bg-blue-800/60 hover:bg-blue-700 px-2.5 py-1 rounded transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              別のタブで大きく開く
            </a>
            <button
              onClick={onClose}
              aria-label="閉じる"
              className="p-1 rounded-lg text-slate-300 hover:text-white hover:bg-blue-800/80 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* スライド iframe */}
        <div className="flex-1 w-full h-full bg-[#0d1117] flex items-center justify-center p-2">
          <iframe
            src={sitePath("slides.html")}
            className="w-full h-full border-0 rounded-lg shadow-inner"
            title="ツクパのしくみのスライド"
          />
        </div>
      </div>
    </div>
  );
};
