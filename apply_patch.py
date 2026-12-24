import io

PATH = "artifacts/mobile/contexts/CardsContext.tsx"
with io.open(PATH, encoding="utf-8") as f:
    src = f.read()
i = src.find("AppState.addEventListener")
print("IDX", i)
print("REPR:")
print(repr(src[i:i+700]))
print("FILELEN", len(src))
