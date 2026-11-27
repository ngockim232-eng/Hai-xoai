/**
 * Returns a cryptographically strong uniform float in [0, 1) when Web Crypto API
 * is available, falling back to Math.random().
 */
export function cryptoRandomFloat(): number {
  if (typeof window !== 'undefined' && window.crypto && typeof window.crypto.getRandomValues === 'function') {
    const array = new Uint32Array(1);
    window.crypto.getRandomValues(array);
    return array[0] / 4294967296;
  }
  return Math.random();
}

/**
 * Cryptographic Fisher–Yates unbiased shuffle.
 */
export function fisherYatesShuffle<T>(items: readonly T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(cryptoRandomFloat() * (i + 1));
    const temp = result[i];
    result[i] = result[j];
    result[j] = temp;
  }
  return result;
}

/**
 * Picks a single random element from a non-empty array using Crypto RNG.
 */
export function pickRandomItem<T>(items: readonly T[]): T {
  const index = Math.floor(cryptoRandomFloat() * items.length);
  return items[index];
}

export const FUNNY_PICK_QUOTES: readonly string[] = [
  'Xoài chín rồi! Hái xem ai nào!',
  'Ối chà! Quả xoài này có bí mật!',
  'Hái một quả xoài, gọi một nhân tài!',
  'Ú òa! Chính là bạn!',
  'Quả xoài này đang chờ một bộ óc siêu đỉnh!',
  'Bác làm vườn đã tìm ra ngôi sao tiếp theo!',
  'Xoài ngon đã có, xin mời bạn trả lời!',
];

export const LOOKING_QUOTES: readonly string[] = [
  'Ồ! Quả xoài kia to tròn quá!',
  'Để bác lại gần hái quả này nhé!',
  'Xoài chín thơm lừng trên cành rồi!',
  'Nhắm chuẩn cuống quả nào!',
  'Quả này chắc chắn giấu tên nhân tài!',
];

export const DEFAULT_STUDENTS_25: readonly string[] = [
  'Nguyễn Minh Anh',
  'Trần Hoàng Bảo',
  'Lê Thảo Chi',
  'Phạm Gia Huy',
  'Hoàng Khánh Linh',
  'Vũ Đức Mạnh',
  'Đặng Ngọc Mai',
  'Bùi Quang Minh',
  'Đỗ Phương Nhi',
  'Hồ Tuấn Kiệt',
  'Ngô Thanh Trúc',
  'Dương Quốc Khánh',
  'Lý Bảo Ngọc',
  'Trịnh Hải Đăng',
  'Mai Quỳnh Anh',
  'Phan Trọng Nghĩa',
  'Đinh Thùy Dương',
  'Cao Nhật Nam',
  'Tạ Hồng Nhung',
  'Lâm Gia Bảo',
  'Chu Minh Thư',
  'Võ Tiến Đạt',
  'Tô Hà Vy',
  'Lưu Anh Khoa',
  'Đoàn Kim Ngân',
];

const EXTRA_SAMPLE_NAMES: readonly string[] = [
  'Nguyễn Tấn Phát',
  'Trần Mỹ Duyên',
  'Lê Hữu Phúc',
  'Phạm Yến Nhi',
  'Hoàng Minh Quân',
  'Vũ Tú Anh',
  'Đặng Nhật Minh',
  'Bùi Ngọc Hân',
  'Đỗ Trung Kiên',
  'Hồ Gia Hân',
  'Ngô Bảo Long',
  'Dương Cẩm Tú',
  'Lý Thiên Ân',
  'Trịnh Uyên Phương',
  'Mai Thành Công',
  'Phan Thảo Nguyên',
  'Đinh Đức Anh',
  'Cao Tuyết Mai',
  'Tạ Minh Khôi',
  'Lâm Kiều Oanh',
];

export function getPresetStudentList(count: number): string[] {
  const pool = [...DEFAULT_STUDENTS_25, ...EXTRA_SAMPLE_NAMES];
  if (count <= pool.length) {
    return pool.slice(0, count);
  }
  const extra: string[] = [];
  for (let i = pool.length + 1; i <= count; i++) {
    extra.push(`Học sinh số ${i}`);
  }
  return [...pool, ...extra];
}

export function parseStudentText(rawText: string): {
  students: string[];
  duplicatesRemoved: number;
} {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const seen = new Set<string>();
  const students: string[] = [];
  let duplicatesRemoved = 0;

  for (const name of lines) {
    const key = name.toLocaleLowerCase('vi');
    if (seen.has(key)) {
      duplicatesRemoved += 1;
    } else {
      seen.add(key);
      students.push(name);
    }
  }

  return { students, duplicatesRemoved };
}
