import { apiFetch } from '../../api';

export type PendingUpload = {
  id: string;
  code: string;
  file: File;
  body: FormData;
};

export async function sendUploads(queue: PendingUpload[]) {
  const failed: PendingUpload[] = [];
  for (const item of queue) {
    if (!item.id) {
      failed.push(item);
      continue;
    }
    try {
      await apiFetch('/attachments', { method: 'POST', body: item.body });
    } catch {
      failed.push(item);
    }
  }
  return failed;
}
