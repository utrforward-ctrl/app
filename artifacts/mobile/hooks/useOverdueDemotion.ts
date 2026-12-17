// Разовая (раз в сутки) демотация просроченных карточек: карточки,
// просроченные больше одного дня, опускаются на одну ступень лестницы
// интервалов и покидают колоду «Просроченные» (см. utils/overdueDemotion).
// Повторные запуски безопасны: демотация не чаще одного раза между показами.
import { useEffect, useRef } from "react";
import { useCards } from "@/contexts/CardsContext";
import { overdueDemotion } from "@/utils/overdueDemotion";

export function useOverdueDemotion() {
  const { cards, ready, updateCard } = useCards();
  const lastDayRef = useRef("");

  useEffect(() => {
    if (!ready) return;
    const today = new Date().toISOString().slice(0, 10);
    if (lastDayRef.current === today) return;
    lastDayRef.current = today;
    for (const card of cards) {
      const patch = overdueDemotion(card);
      if (patch) updateCard(card.id, patch);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, cards]);
}
