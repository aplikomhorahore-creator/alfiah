import { ChevronLeft, ChevronRight } from 'lucide-react';
import { DAY_HEADERS, MONTH_NAMES, getDayInfo, toIsoDate } from '../lib/calendar';
import type { BlockRecord, BookingPublic, Room } from '../lib/types';

interface CalendarGridProps {
  rooms: Room[];
  venueId: string;
  onSelectVenue: (id: string) => void;
  year: number;
  month: number;
  onChangeMonth: (delta: number) => void;
  todayIso: string;
  blocks: Record<string, BlockRecord>;
  bookings: Record<string, BookingPublic>;
  selectedDate: string | null;
  onSelectDate: (iso: string) => void;
  adminMode?: boolean;
}

export function CalendarGrid({
  rooms,
  venueId,
  onSelectVenue,
  year,
  month,
  onChangeMonth,
  todayIso,
  blocks,
  bookings,
  selectedDate,
  onSelectDate,
  adminMode = false,
}: CalendarGridProps) {
  const now = new Date();
  const minMonthKey = now.getFullYear() * 12 + now.getMonth();
  const curMonthKey = year * 12 + month;
  const maxMonthKey = minMonthKey + 24;

  const firstDayOffset = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6">
      {/* Venue segmented selector */}
      <div className="mb-5">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2.5">
          Pilih tempat
        </p>
        <div className="flex flex-wrap gap-1.5">
          {rooms.map((room) => {
            const active = room.id === venueId;
            return (
              <button
                key={room.id}
                type="button"
                onClick={() => onSelectVenue(room.id)}
                className={`px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500 ${
                  active
                    ? 'bg-navy-900 dark:bg-gold-500 text-white dark:text-navy-950 border-navy-900 dark:border-gold-500'
                    : 'bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-gold-500 dark:hover:border-gold-400'
                }`}
              >
                {room.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Month header */}
      <div className="flex items-center justify-between mb-4 pt-1 border-t border-slate-100 dark:border-slate-800">
        <button
          type="button"
          onClick={() => onChangeMonth(-1)}
          disabled={curMonthKey <= minMonthKey}
          aria-label="Bulan sebelumnya"
          className="w-10 h-10 flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums">
          {MONTH_NAMES[month]} {year}
        </h2>
        <button
          type="button"
          onClick={() => onChangeMonth(1)}
          disabled={curMonthKey >= maxMonthKey}
          aria-label="Bulan berikutnya"
          className="w-10 h-10 flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {/* Weekday headers */}
      <div className="grid grid-cols-7 gap-1.5 sm:gap-2 mb-2">
        {DAY_HEADERS.map((label, idx) => (
          <div
            key={label}
            className={`text-center text-xs font-semibold py-1 ${
              idx === 6
                ? 'text-red-700 dark:text-red-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {label}
          </div>
        ))}
      </div>

      {/* Day cells */}
      <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
        {Array.from({ length: firstDayOffset }).map((_, i) => (
          <div key={`empty-${i}`} aria-hidden="true" />
        ))}

        {Array.from({ length: daysInMonth }).map((_, idx) => {
          const day = idx + 1;
          const iso = toIsoDate(year, month, day);
          const info = getDayInfo(venueId, iso, todayIso, blocks, bookings);
          const selectable = adminMode
            ? info.type !== 'past'
            : info.type === 'free' || info.type === 'part' || info.type === 'pend';
          const isSelected = selectedDate === iso;
          const isToday = iso === todayIso;

          let colorClasses = '';
          if (info.type === 'past') {
            colorClasses = 'bg-transparent text-slate-400 dark:text-slate-600 opacity-50';
          } else if (info.type === 'free') {
            colorClasses = 'cal-day-free';
          } else if (info.type === 'red') {
            colorClasses = 'cal-day-red';
          } else if (info.type === 'blk') {
            colorClasses = 'cal-day-blk';
          } else if (info.type === 'pend') {
            colorClasses = 'cal-day-pend';
          } else if (info.type === 'booked') {
            colorClasses = 'cal-day-booked';
          } else if (info.type === 'part') {
            colorClasses = 'cal-day-part';
          }

          return (
            <button
              key={iso}
              type="button"
              disabled={!selectable}
              onClick={() => onSelectDate(iso)}
              title={info.why}
              aria-label={`${day} ${MONTH_NAMES[month]} ${year}: ${info.why}`}
              aria-pressed={isSelected}
              className={`relative aspect-square rounded-xl flex flex-col items-center justify-center text-sm sm:text-base font-bold tabular-nums transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500 ${colorClasses} ${
                selectable
                  ? 'cursor-pointer hover:-translate-y-0.5 hover:shadow-sm'
                  : 'cursor-not-allowed'
              } ${
                isSelected
                  ? 'ring-2 ring-navy-900 dark:ring-gold-400 ring-offset-2 ring-offset-white dark:ring-offset-slate-900 z-10'
                  : ''
              }`}
            >
              <span>{day}</span>
              {isToday && (
                <span className="text-[9px] leading-none font-semibold mt-0.5 opacity-80">
                  Hari ini
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Legend */}
      <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-600 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded cal-day-free border border-black/5 dark:border-white/10" aria-hidden="true" />
          Kosong
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded cal-day-red border border-black/5 dark:border-white/10" aria-hidden="true" />
          Tanggal merah / libur
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded cal-day-pend border border-black/5 dark:border-white/10" aria-hidden="true" />
          Diproses
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded cal-day-part border border-black/5 dark:border-white/10" aria-hidden="true" />
          Sebagian terisi
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded cal-day-booked border border-black/5 dark:border-white/10" aria-hidden="true" />
          Penuh
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded cal-day-blk border border-black/5 dark:border-white/10" aria-hidden="true" />
          Ditutup
        </span>
      </div>
    </div>
  );
}
