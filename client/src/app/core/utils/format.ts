/** A size such as "58.6 KB". Wrapped in a left-to-right isolate so the number stays before its unit inside right-to-left (Arabic) text. */
export function formatSize(bytes: number): string {
  if (bytes < 1024) return `\u2066${bytes} B\u2069`;
  const u = ['KB', 'MB', 'GB', 'TB']; let i = -1;
  do { bytes /= 1024; i++; } while (bytes >= 1024 && i < u.length - 1);
  return `\u2066${bytes.toFixed(1)} ${u[i]}\u2069`;
}

/** The readable message of a failed request: the server answers { message } (BusinessException, refused calls) or { error } (older calls). */
export function errMsg(e: any): string {
  return e?.error?.message ?? e?.error?.error ?? (e?.error?.errors?.join?.('؛ '))
    ?? (e?.status === 0 ? 'تعذّر الاتصال بالخادم' : e?.status === 403 ? 'ليست لديك صلاحية للقيام بذلك.' : e?.status === 401 ? 'يجب تسجيل الدخول أولًا.' : 'فشل الطلب');
}

/** The Arabic name of a role (the two system roles; any other role shows its own name). */
export function roleLabel(name: string): string {
  return name === 'Admin' ? 'مشرف' : name === 'User' ? 'مستخدم' : name === 'None' ? 'بلا دور' : name;
}
