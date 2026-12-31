"""Patch the pinned release build recipe and fail if its layout changes."""
from pathlib import Path

recipe = Path("transports/Dockerfile").read_text()


def replace(old, new):
    global recipe
    if recipe.count(old) != 1:
        raise SystemExit(f"Unexpected upstream build recipe around {old!r}")
    recipe = recipe.replace(old, new)


replace(" -extldflags '-static'", "")
replace("LICENSE_STATIC_LIBC=musl ", "")
replace("  # Verify build succeeded", """  RUN go test -trimpath -tags sqlite_static ./nomadplugin
  RUN go build -trimpath -tags sqlite_static -buildmode=plugin -o /app/nomad.so ./nomadplugin
  RUN go run -trimpath -tags sqlite_static ./nomadplugin/check /app/nomad.so
  # Verify build succeeded""")
replace("COPY --from=builder /app/main .", """COPY --from=builder /app/main .
  COPY --from=builder /app/nomad.so /app/nomad.so""")
Path("Dockerfile.nomad").write_text(recipe)
