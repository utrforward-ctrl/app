import io, sys

PATH = "artifacts/mobile/contexts/CardsContext.tsx"
OLD = """AppState.addEventListener("change", (next: AppStateStatus) => {
      if (lastState !== "active" && next === "active") {
        pollRef.current();
      }
      lastState = next;
    });"""
NEW = """AppState.addEventListener("change", (next: AppStateStatus) => {
      if (lastState !== "active" && next === "active") {
        pollRef.current();
      }
      // Фикс 24.12: при уходе в фон дожимаем несинхронизированные изменения,
      // пока Android не остановил таймеры, — иначе решения, сделанные прямо
      // перед сворачиванием, могут не доехать до сервера до следующего запуска
      // (наблюдали 24.12 в 00:00: события дошли, карточки — нет).
      if (lastState === "active" && next !== "active") {
        if (syncTimer.current) {
          clearTimeout(syncTimer.current);
          syncTimer.current = null;
        }
        void pollRef.current();
      }
      lastState = next;
    });"""

with io.open(PATH, encoding="utf-8") as f:
    src = f.read()

count = src.count(OLD)
if count != 1:
    print("FAIL: anchor found %d times (expected 1)" % count)
    sys.exit(1)

with io.open(PATH, "w", encoding="utf-8", newline="") as f:
    f.write(src.replace(OLD, NEW))

print("PATCH OK")
