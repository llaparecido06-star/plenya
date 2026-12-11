import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronLeft, ChevronRight, X, Droplets, Heart, Star, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSelectedDate } from '@/contexts/SelectedDateContext';
import { useHistoricalData } from '@/hooks/useHistoricalData';
import { useCycle } from '@/contexts/CycleContext';
import { useLifePhase } from '@/hooks/useLifePhase';
import { useMenstruationLog } from '@/hooks/useMenstruationLog';
import { format, isSameDay } from 'date-fns';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MONTHS = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];

interface HistoryCalendarProps {
  onClose?: () => void;
  onDaySelect?: () => void;
}

const HistoryCalendar: React.FC<HistoryCalendarProps> = ({ onClose, onDaySelect }) => {
  const { selectedDate, setSelectedDate, isToday, goToToday } = useSelectedDate();
  const { datesWithData } = useHistoricalData();
  const { getPredictedPeriodDates, cycleLength, lastPeriodStart, periodDuration } = useCycle();
  const { isTryingToConceive, lifePhase } = useLifePhase();
  const { user } = useAuth();
  const { menstruationDates, toggleMenstruation, isMenstruating, emergencyContraceptionDates } = useMenstruationLog();
  
  const [viewMonth, setViewMonth] = useState(new Date(selectedDate));
  const [intimacyDates, setIntimacyDates] = useState<string[]>([]);
  const [newlyAddedDates, setNewlyAddedDates] = useState<string[]>([]);
  const [menstruationDialogOpen, setMenstruationDialogOpen] = useState(false);
  const [selectedDayForMenstruation, setSelectedDayForMenstruation] = useState<Date | null>(null);
  const [menstruationAction, setMenstruationAction] = useState<'add' | 'remove' | 'remove_expected'>('add');
  const [longPressingDay, setLongPressingDay] = useState<number | null>(null);
  
  // Use ref to track previous dates for comparison without causing re-renders
  const previousDatesRef = React.useRef<string[]>([]);
  // Fetch intimacy log dates
  const fetchIntimacyDates = React.useCallback(async (isRefresh = false) => {
    if (!user) return;
    
    const sixtyDaysAgo = new Date();
    sixtyDaysAgo.setDate(sixtyDaysAgo.getDate() - 60);
    
    const { data, error } = await supabase
      .from('plenya_intimacy_logs')
      .select('log_date, sensation_physical')
      .eq('user_id', user.id)
      .gte('log_date', sixtyDaysAgo.toISOString().split('T')[0]);
    
    if (!error && data) {
      // Only include dates that have actual intimacy activity
      const datesWithActivity = data
        .filter(log => log.sensation_physical && log.sensation_physical.length > 0)
        .map(log => log.log_date);
      
      // Track newly added dates for animation
      if (isRefresh) {
        const newDates = datesWithActivity.filter(d => !previousDatesRef.current.includes(d));
        if (newDates.length > 0) {
          setNewlyAddedDates(newDates);
          // Clear animation after 2 seconds
          setTimeout(() => setNewlyAddedDates([]), 2000);
        }
      }
      
      previousDatesRef.current = datesWithActivity;
      setIntimacyDates(datesWithActivity);
    }
  }, [user]);

  // Initial fetch
  React.useEffect(() => {
    fetchIntimacyDates();
  }, [user]); // Only depend on user, not fetchIntimacyDates

  // Listen for intimacy log saves to refresh calendar
  React.useEffect(() => {
    const handleIntimacySaved = () => {
      // Small delay to ensure DB has saved
      setTimeout(() => {
        fetchIntimacyDates(true);
      }, 100);
    };
    
    window.addEventListener('intimacy-log-saved', handleIntimacySaved);
    return () => {
      window.removeEventListener('intimacy-log-saved', handleIntimacySaved);
    };
  }, [fetchIntimacyDates]);

  // Force re-render when DUM is synced (menstruation manually marked)
  const [, forceUpdate] = React.useReducer(x => x + 1, 0);
  
  React.useEffect(() => {
    const handleDUMSync = () => {
      // Give time for CycleContext to refresh
      setTimeout(() => {
        forceUpdate();
      }, 300);
    };
    
    const handleMenstruationUpdate = () => {
      forceUpdate();
    };
    
    window.addEventListener('dum-synced', handleDUMSync);
    window.addEventListener('menstruation-log-updated', handleMenstruationUpdate);
    
    return () => {
      window.removeEventListener('dum-synced', handleDUMSync);
      window.removeEventListener('menstruation-log-updated', handleMenstruationUpdate);
    };
  }, []);

  // Get predicted period dates for the current view (only for non-menopause users)
  // Adjust for emergency contraception (+7 days)
  const predictedPeriodDates = useMemo(() => {
    if (lifePhase === 'menopause') return []; // No predictions for menopause
    
    let dates = getPredictedPeriodDates(6); // 6 months ahead
    
    // If there's a recent emergency contraception, shift predictions by +7 days
    if (emergencyContraceptionDates.length > 0) {
      const sorted = [...emergencyContraceptionDates].sort((a, b) => 
        new Date(b).getTime() - new Date(a).getTime()
      );
      const mostRecentEC = new Date(sorted[0]);
      const today = new Date();
      const daysSinceEC = Math.floor((today.getTime() - mostRecentEC.getTime()) / (1000 * 60 * 60 * 24));
      
      // Only apply adjustment if EC was within last 30 days
      if (daysSinceEC <= 30) {
        dates = dates.map(d => {
          const newDate = new Date(d);
          newDate.setDate(newDate.getDate() + 7);
          return newDate;
        });
      }
    }
    
    return dates;
  }, [getPredictedPeriodDates, lifePhase, emergencyContraceptionDates]);

  // Calculate expected period continuation days (when user marks day 1, show days 2-5 as expected)
  const expectedPeriodDays = useMemo(() => {
    const expectedDates: string[] = [];
    
    // Sort menstruation dates to find period starts
    const sortedDates = [...menstruationDates].sort();
    const processedStarts: string[] = [];
    
    for (const dateStr of sortedDates) {
      // Check if this date is the start of a new period (not consecutive to previous)
      const prevDay = new Date(dateStr);
      prevDay.setDate(prevDay.getDate() - 1);
      const prevDayStr = prevDay.toISOString().split('T')[0];
      
      if (!menstruationDates.includes(prevDayStr)) {
        // This is a period start - mark next days as expected
        processedStarts.push(dateStr);
        const startDate = new Date(dateStr);
        
        for (let i = 1; i < periodDuration; i++) {
          const expectedDate = new Date(startDate);
          expectedDate.setDate(startDate.getDate() + i);
          const expectedDateStr = expectedDate.toISOString().split('T')[0];
          
          // Only add if not already manually marked and not in the future
          if (!menstruationDates.includes(expectedDateStr)) {
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            if (expectedDate <= today) {
              expectedDates.push(expectedDateStr);
            }
          }
        }
      }
    }
    
    return expectedDates;
  }, [menstruationDates, periodDuration]);

  // Calculate fertile window dates for trying to conceive users
  const fertileWindowDates = useMemo(() => {
    if (!isTryingToConceive || !lastPeriodStart || lifePhase !== 'menstruating') return [];
    
    const dates: Date[] = [];
    const ovulationDay = cycleLength - 14;
    const fertileStart = ovulationDay - 4;
    const fertileEnd = ovulationDay + 1;
    
    // Calculate fertile days for next 3 cycles
    for (let cycle = 0; cycle < 3; cycle++) {
      const cycleStartOffset = cycle * cycleLength;
      for (let day = fertileStart; day <= fertileEnd; day++) {
        const fertileDate = new Date(lastPeriodStart);
        fertileDate.setDate(lastPeriodStart.getDate() + cycleStartOffset + day - 1);
        dates.push(fertileDate);
      }
    }
    
    return dates;
  }, [isTryingToConceive, lastPeriodStart, cycleLength, lifePhase]);

  const getDaysInMonth = (date: Date) => {
    const year = date.getFullYear();
    const month = date.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const daysInMonth = lastDay.getDate();
    const startingDay = firstDay.getDay();

    const days: (number | null)[] = [];
    
    for (let i = 0; i < startingDay; i++) {
      days.push(null);
    }
    
    for (let i = 1; i <= daysInMonth; i++) {
      days.push(i);
    }

    return days;
  };

  const days = getDaysInMonth(viewMonth);

  const goToPreviousMonth = () => {
    setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() - 1, 1));
  };

  const goToNextMonth = () => {
    setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1));
  };

  const handleDayClick = (day: number) => {
    const newDate = new Date(viewMonth.getFullYear(), viewMonth.getMonth(), day);
    if (newDate <= new Date()) {
      setSelectedDate(newDate);
      onDaySelect?.();
    }
  };

  // Long press to toggle menstruation (for past days only) - BLOCKED for pregnant users
  const handleDayLongPress = async (day: number) => {
    if (lifePhase === 'pregnant') return;
    
    const date = new Date(viewMonth.getFullYear(), viewMonth.getMonth(), day);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (date > today) return;

    const dateStr = `${viewMonth.getFullYear()}-${String(viewMonth.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const isAlreadyMarked = menstruationDates.includes(dateStr);
    const isExpected = expectedPeriodDays.includes(dateStr);

    if (isAlreadyMarked) {
      setSelectedDayForMenstruation(date);
      setMenstruationAction('remove');
      setMenstruationDialogOpen(true);
    } else if (isExpected) {
      // Remove expected continuation day — shorten period from this day onward
      setSelectedDayForMenstruation(date);
      setMenstruationAction('remove_expected');
      setMenstruationDialogOpen(true);
    } else {
      setSelectedDayForMenstruation(date);
      setMenstruationAction('add');
      setMenstruationDialogOpen(true);
    }
  };

  const handleMenstruationConfirm = async () => {
    if (!selectedDayForMenstruation || !user) {
      setMenstruationDialogOpen(false);
      setSelectedDayForMenstruation(null);
      return;
    }

    if (menstruationAction === 'add') {
      // Find existing menstruation dates within 14 days and remove them first
      const targetTime = selectedDayForMenstruation.getTime();
      const datesToRemove = menstruationDates.filter(dateStr => {
        const existingDate = new Date(dateStr);
        const diffDays = Math.abs(Math.round((targetTime - existingDate.getTime()) / (1000 * 60 * 60 * 24)));
        return diffDays <= 14 && diffDays > 0;
      });

      for (const dateStr of datesToRemove) {
        await supabase
          .from('plenya_menstruation_logs')
          .delete()
          .eq('user_id', user.id)
          .eq('log_date', dateStr);
      }

      await toggleMenstruation(selectedDayForMenstruation);
    } else if (menstruationAction === 'remove_expected') {
      // Find the period start for this expected day and calculate new duration
      const sortedDates = [...menstruationDates].sort();
      let periodStartDate: string | null = null;

      // Walk backwards from the expected day to find the period start
      const expectedDate = new Date(selectedDayForMenstruation);
      for (let i = 1; i <= periodDuration; i++) {
        const checkDate = new Date(expectedDate);
        checkDate.setDate(expectedDate.getDate() - i);
        const checkStr = checkDate.toISOString().split('T')[0];
        if (menstruationDates.includes(checkStr)) {
          // Check if this is a period start (no previous consecutive day)
          const prevDay = new Date(checkDate);
          prevDay.setDate(prevDay.getDate() - 1);
          const prevStr = prevDay.toISOString().split('T')[0];
          if (!menstruationDates.includes(prevStr)) {
            periodStartDate = checkStr;
          }
        }
      }

      if (periodStartDate) {
        // Calculate new duration: days from period start to the day BEFORE the removed one
        const start = new Date(periodStartDate);
        const diffDays = Math.round((expectedDate.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
        const newDuration = Math.max(1, diffDays); // At least 1 day

        // Update period duration in profile
        await supabase
          .from('plenya_profiles')
          .update({ period_duration: newDuration })
          .eq('user_id', user.id);

        // Dispatch event to refresh
        window.dispatchEvent(new CustomEvent('profile-updated'));
        window.dispatchEvent(new CustomEvent('menstruation-log-updated'));
      }
    } else {
      // Remove manually marked day
      await toggleMenstruation(selectedDayForMenstruation);
    }

    setMenstruationDialogOpen(false);
    setSelectedDayForMenstruation(null);
  };

  const isManualMenstruation = (day: number): boolean => {
    const dateStr = `${viewMonth.getFullYear()}-${String(viewMonth.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return menstruationDates.includes(dateStr);
  };

  const isExpectedPeriodDay = (day: number): boolean => {
    const dateStr = `${viewMonth.getFullYear()}-${String(viewMonth.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return expectedPeriodDays.includes(dateStr);
  };

  const isDateWithData = (day: number): boolean => {
    const dateStr = `${viewMonth.getFullYear()}-${String(viewMonth.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return datesWithData.includes(dateStr);
  };

  const hasIntimacyLog = (day: number): boolean => {
    const dateStr = `${viewMonth.getFullYear()}-${String(viewMonth.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return intimacyDates.includes(dateStr);
  };

  const isNewlyAddedIntimacy = (day: number): boolean => {
    const dateStr = `${viewMonth.getFullYear()}-${String(viewMonth.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return newlyAddedDates.includes(dateStr);
  };

  const isPredictedPeriod = (day: number): boolean => {
    const date = new Date(viewMonth.getFullYear(), viewMonth.getMonth(), day);
    return predictedPeriodDates.some(periodDate => isSameDay(periodDate, date));
  };

  const isFertileDay = (day: number): boolean => {
    if (!isTryingToConceive) return false;
    const date = new Date(viewMonth.getFullYear(), viewMonth.getMonth(), day);
    return fertileWindowDates.some(fertileDate => isSameDay(fertileDate, date));
  };

  const isSelectedDay = (day: number): boolean => {
    return (
      day === selectedDate.getDate() &&
      viewMonth.getMonth() === selectedDate.getMonth() &&
      viewMonth.getFullYear() === selectedDate.getFullYear()
    );
  };

  const isTodayDay = (day: number): boolean => {
    const today = new Date();
    return (
      day === today.getDate() &&
      viewMonth.getMonth() === today.getMonth() &&
      viewMonth.getFullYear() === today.getFullYear()
    );
  };

  const isFutureDay = (day: number): boolean => {
    const date = new Date(viewMonth.getFullYear(), viewMonth.getMonth(), day);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return date > today;
  };

  return (
    <motion.div
      className="glass-card p-4"
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={goToPreviousMonth}>
            <ChevronLeft className="w-4 h-4" />
          </Button>
          <span className="font-semibold text-foreground min-w-[140px] text-center">
            {MONTHS[viewMonth.getMonth()]} {viewMonth.getFullYear()}
          </span>
          <Button variant="ghost" size="icon" onClick={goToNextMonth}>
            <ChevronRight className="w-4 h-4" />
          </Button>
        </div>
        <div className="flex items-center gap-1">
          {!isToday && (
            <Button variant="outline" size="sm" onClick={goToToday}>
              Hoje
            </Button>
          )}
          {onClose && (
            <Button variant="outline" size="icon" className="h-8 w-8 rounded-full" onClick={onClose}>
              <X className="w-4 h-4" />
            </Button>
          )}
        </div>
      </div>

      {/* Weekday headers */}
      <div className="grid grid-cols-7 gap-1 mb-2">
        {WEEKDAYS.map((day) => (
          <div key={day} className="text-center text-xs text-muted-foreground font-medium py-1">
            {day}
          </div>
        ))}
      </div>

      {/* Days grid */}
      <div className="grid grid-cols-7 gap-1">
        {days.map((day, index) => {
          let pressTimer: NodeJS.Timeout | null = null;
          let longPressTriggered = false;
          
          return (
            <div key={index} className="aspect-square flex items-center justify-center">
              {day !== null && (
                <button
                  onClick={() => {
                    if (longPressTriggered) {
                      longPressTriggered = false;
                      return;
                    }
                    if (!isFutureDay(day)) handleDayClick(day);
                  }}
                  onMouseDown={() => {
                    longPressTriggered = false;
                    if ((isManualMenstruation(day) || isExpectedPeriodDay(day)) && !isFutureDay(day)) {
                      setLongPressingDay(day);
                    }
                    pressTimer = setTimeout(() => {
                      longPressTriggered = true;
                      setLongPressingDay(null);
                      handleDayLongPress(day);
                    }, 500);
                  }}
                  onMouseUp={() => {
                    if (pressTimer) clearTimeout(pressTimer);
                    setLongPressingDay(null);
                  }}
                  onMouseLeave={() => {
                    if (pressTimer) clearTimeout(pressTimer);
                    setLongPressingDay(null);
                  }}
                  onTouchStart={(e) => {
                    longPressTriggered = false;
                    if ((isManualMenstruation(day) || isExpectedPeriodDay(day)) && !isFutureDay(day)) {
                      setLongPressingDay(day);
                    }
                    pressTimer = setTimeout(() => {
                      longPressTriggered = true;
                      setLongPressingDay(null);
                      handleDayLongPress(day);
                    }, 500);
                  }}
                  onTouchEnd={(e) => {
                    if (pressTimer) clearTimeout(pressTimer);
                    setLongPressingDay(null);
                    if (longPressTriggered) {
                      e.preventDefault();
                    }
                  }}
                  onTouchMove={() => {
                    if (pressTimer) clearTimeout(pressTimer);
                    setLongPressingDay(null);
                  }}
                  disabled={false}
                  className={`
                    relative w-9 h-9 rounded-full flex items-center justify-center text-sm font-medium
                    transition-all duration-200
                    ${isSelectedDay(day) 
                      ? 'bg-primary text-primary-foreground' 
                      : isManualMenstruation(day)
                        ? 'bg-red-500 text-white'
                        : isExpectedPeriodDay(day)
                          ? 'bg-red-400/60 text-white'
                          : isTodayDay(day)
                            ? 'bg-primary/20 text-primary'
                            : isFertileDay(day) && !isFutureDay(day)
                              ? 'bg-amber-500/20 text-amber-600 border border-amber-500/30'
                              : isFertileDay(day) && isFutureDay(day)
                                ? 'bg-amber-500/10 text-amber-500/70 border border-amber-500/20'
                                : isPredictedPeriod(day) && isFutureDay(day)
                                  ? 'bg-red-500/20 text-red-500 border border-red-500/30'
                                  : isFutureDay(day)
                                    ? 'text-muted-foreground/40'
                                    : 'text-foreground hover:bg-muted'
                    }
                  `}
                >
                  {day}
                  {/* Manual menstruation indicator — show X when long pressing */}
                  {isManualMenstruation(day) && !isSelectedDay(day) && (
                    longPressingDay === day ? (
                      <motion.span
                        className="absolute -top-0.5 -right-0.5"
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        transition={{ duration: 0.15 }}
                      >
                        <XCircle className="w-3.5 h-3.5 text-white drop-shadow-sm" />
                      </motion.span>
                    ) : (
                      <Droplets className="absolute -top-0.5 -right-0.5 w-3 h-3 text-white" />
                    )
                  )}
                  {/* Expected period day indicator — show X when long pressing */}
                  {isExpectedPeriodDay(day) && !isSelectedDay(day) && !isManualMenstruation(day) && (
                    longPressingDay === day ? (
                      <motion.span
                        className="absolute -top-0.5 -right-0.5"
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        transition={{ duration: 0.15 }}
                      >
                        <XCircle className="w-3.5 h-3.5 text-white drop-shadow-sm" />
                      </motion.span>
                    ) : (
                      <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-red-300/80 border border-white/50" />
                    )
                  )}
                  {/* Fertile day indicator - golden star for trying to conceive */}
                  {isFertileDay(day) && !isSelectedDay(day) && !isManualMenstruation(day) && (
                    <Star 
                      className="absolute -top-0.5 -right-0.5 w-3 h-3 text-amber-500" 
                      fill="currentColor"
                    />
                  )}
                  {/* Predicted period indicator */}
                  {isPredictedPeriod(day) && isFutureDay(day) && !isSelectedDay(day) && !isFertileDay(day) && (
                    <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-red-500" />
                  )}
                  {/* Intimacy log indicator - purple heart with animation */}
                  {hasIntimacyLog(day) && !isSelectedDay(day) && !isFutureDay(day) && !isFertileDay(day) && !isManualMenstruation(day) && (
                    <motion.span 
                      className="absolute -top-0.5 -right-0.5 text-purple-500"
                      initial={isNewlyAddedIntimacy(day) ? { scale: 0, opacity: 0 } : false}
                      animate={isNewlyAddedIntimacy(day) ? { 
                        scale: [0, 1.3, 1], 
                        opacity: 1 
                      } : {}}
                      transition={{ duration: 0.4, ease: "easeOut" }}
                    >
                      <Heart 
                        className={`w-3 h-3 ${isNewlyAddedIntimacy(day) ? 'animate-pulse' : ''}`} 
                        fill="currentColor" 
                      />
                    </motion.span>
                  )}
                  {/* Data indicator dot */}
                  {isDateWithData(day) && !isSelectedDay(day) && !isFutureDay(day) && !hasIntimacyLog(day) && !isFertileDay(day) && !isManualMenstruation(day) && (
                    <span className="absolute bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-primary" />
                  )}
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-4 pt-3 border-t border-border text-xs text-muted-foreground">
        <div className="flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-primary" />
          <span>Registro</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-4 h-4 rounded-full bg-red-500 flex items-center justify-center">
            <Droplets className="w-2.5 h-2.5 text-white" />
          </div>
          <span>Menstruação</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-4 h-4 rounded-full bg-red-400/60 flex items-center justify-center">
            <span className="w-2 h-2 rounded-full bg-red-300/80 border border-white/50" />
          </div>
          <span>Continuação</span>
        </div>
        <div className="flex items-center gap-1.5">
          <Heart className="w-3 h-3 text-purple-500" fill="currentColor" />
          <span>Intimidade</span>
        </div>
        {isTryingToConceive && (
          <div className="flex items-center gap-1.5">
            <Star className="w-3 h-3 text-amber-500" fill="currentColor" />
            <span>Fértil</span>
          </div>
        )}
        {lifePhase !== 'menopause' && (
          <div className="flex items-center gap-1.5">
            <div className="w-4 h-4 rounded-full bg-red-500/20 border border-red-500/30 flex items-center justify-center">
              <Droplets className="w-2.5 h-2.5 text-red-500" />
            </div>
            <span>Previsão</span>
          </div>
        )}
      </div>
      
      {/* Tip for long press - hide for pregnant users */}
      {lifePhase !== 'pregnant' && (
        <p className="text-xs text-center text-muted-foreground mt-2">
          💡 Segure um dia para marcar/desmarcar menstruação
        </p>
      )}

      {/* Menstruation Toggle Dialog */}
      <AlertDialog open={menstruationDialogOpen} onOpenChange={setMenstruationDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Droplets className="w-5 h-5 text-red-500" />
              {menstruationAction === 'remove' || menstruationAction === 'remove_expected'
                ? 'Encurtar Menstruação' 
                : 'Registrar Menstruação'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {selectedDayForMenstruation && (
                <>
                  Dia {selectedDayForMenstruation.getDate()} de {MONTHS[selectedDayForMenstruation.getMonth()]}
                  <br />
                  {menstruationAction === 'remove'
                    ? 'Deseja remover este dia como menstruação?'
                    : menstruationAction === 'remove_expected'
                      ? 'A menstruação terminou antes deste dia? A duração será ajustada automaticamente.'
                      : 'Deseja marcar este dia como início da menstruação? Datas próximas (até 14 dias) serão substituídas.'}
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction 
              onClick={handleMenstruationConfirm}
              className="bg-red-500 hover:bg-red-600"
            >
              {menstruationAction === 'remove' || menstruationAction === 'remove_expected' ? 'Remover' : 'Marcar'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </motion.div>
  );
};

export default HistoryCalendar;
