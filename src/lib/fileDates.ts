import { statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Get Created and Updated dates for a file from the filesystem: birthtime for
 * Created, mtime for Updated.
 */
export interface FileDates {
  created: Date;
  modified: Date;
}

export function getFileDates(file: string, srcDir: string): FileDates {
  const stat = statSync(join(srcDir, file));
  return {
    created: stat.birthtime,
    modified: stat.mtime,
  };
}
