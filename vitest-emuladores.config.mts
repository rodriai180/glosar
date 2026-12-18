import { defineConfig } from 'vitest/config';

// Los tests *.emu.spec.ts comparten los emuladores: corren de a un archivo para no pisarse los datos
export default defineConfig({
  test: { fileParallelism: false },
});
