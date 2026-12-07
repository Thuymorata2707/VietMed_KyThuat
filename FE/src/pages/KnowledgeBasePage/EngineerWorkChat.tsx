import { Textarea } from '@/components/ui/textarea';
import { Loader2, MessageCircle, Send, Users } from 'lucide-react';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiUser, apiFetch } from '../../api';

type EngineerChatMessage = {
  id: string;
  content: string;
  createdAt: string;
  sender: {
    id: string;
    fullName?: string | null;
    email?: string | null;
    role?: { name?: string | null } | null;
    engineerProfile?: { photoUrl?: string | null } | null;
  };
};

export function EngineerWorkChat({ user }: { user: ApiUser }) {
  const queryClient = useQueryClient();
  const [content, setContent] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const shouldStickToBottom = useRef(true);
  const messagesQuery = useQuery({
    queryKey: ['engineer-chat', 'messages'],
    queryFn: () => apiFetch<EngineerChatMessage[]>('/engineer-chat/messages'),
    refetchInterval: 5000,
    refetchIntervalInBackground: false,
  });
  const sendMutation = useMutation({
    mutationFn: (message: string) => apiFetch<EngineerChatMessage>('/engineer-chat/messages', {
      method: 'POST',
      body: JSON.stringify({ content: message }),
    }),
    onSuccess: async () => {
      setContent('');
      await queryClient.invalidateQueries({ queryKey: ['engineer-chat', 'messages'] });
    },
  });

  const messages = messagesQuery.data ?? [];
  useEffect(() => {
    if (shouldStickToBottom.current) bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = content.trim();
    if (!message || sendMutation.isPending) return;
    sendMutation.mutate(message);
  }

  const error = messagesQuery.error instanceof Error
    ? messagesQuery.error.message
    : sendMutation.error instanceof Error
      ? sendMutation.error.message
      : '';

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary"><Users size={19} /></span>
          <div>
            <h2 className="font-semibold text-foreground">Trao đổi công việc</h2>
            <span className="text-xs text-muted-foreground">Phòng chung kỹ sư</span>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <span className="h-2 w-2 rounded-full bg-emerald-500" /> Cập nhật mỗi 5 giây
        </span>
      </header>

      <div
        aria-live="polite"
        className="grid h-[min(58vh,600px)] min-h-[340px] content-start gap-3 overflow-y-auto bg-[#f8f9fa] p-4 sm:p-5"
        onScroll={(event) => {
          const element = event.currentTarget;
          shouldStickToBottom.current = element.scrollHeight - element.scrollTop - element.clientHeight < 80;
        }}
        ref={messagesContainerRef}
      >
        {messagesQuery.isLoading ? (
          <div className="grid min-h-48 place-items-center text-sm text-muted-foreground"><Loader2 className="spin-icon" size={19} />Đang tải trao đổi</div>
        ) : null}
        {!messagesQuery.isLoading && !error && messages.length === 0 ? (
          <div className="grid min-h-48 content-center justify-items-center gap-2 rounded-lg border border-dashed border-border bg-card p-6 text-center">
            <MessageCircle className="text-muted-foreground" size={24} />
            <strong className="text-sm text-foreground">Chưa có trao đổi nào</strong>
          </div>
        ) : null}
        {messages.map((message) => {
          const ownMessage = message.sender.id === user.id;
          const senderName = ownMessage ? 'Bạn' : message.sender.fullName || message.sender.email || 'Kỹ sư';
          const photoUrl = ownMessage ? user.engineerProfile?.photoUrl : message.sender.engineerProfile?.photoUrl;
          return (
            <article className={`flex max-w-full items-end gap-2 ${ownMessage ? 'ml-auto flex-row-reverse' : 'mr-auto'}`} key={message.id}>
              <MessageAvatar name={senderName} photoUrl={photoUrl} />
              <div className={`grid max-w-[min(78vw,620px)] gap-1 ${ownMessage ? 'justify-items-end' : 'justify-items-start'}`}>
                <div className="flex items-baseline gap-2 px-1 text-xs text-muted-foreground">
                  <strong className="font-semibold text-foreground">{senderName}</strong>
                  <time dateTime={message.createdAt}>{formatMessageTime(message.createdAt)}</time>
                </div>
                <p className={`whitespace-pre-wrap break-words rounded-lg border px-3 py-2.5 text-sm leading-6 ${ownMessage ? 'border-[#8d1825] bg-[#8d1825] text-white' : 'border-border bg-card text-foreground'}`}>
                  {message.content}
                </p>
              </div>
            </article>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {error ? <div className="border-t border-[#fecdd3] bg-[#fff1f3] px-4 py-3 text-sm text-[#b5121b]">Không tải/gửi được tin nhắn: {error}</div> : null}
      <form className="flex items-end gap-2 border-t border-border bg-card p-3 sm:p-4" onSubmit={handleSubmit}>
        <label className="sr-only" htmlFor="engineer-chat-message">Tin nhắn</label>
        <Textarea
          className="form-input min-h-11 max-h-32 flex-1 resize-y py-2.5"
          id="engineer-chat-message"
          maxLength={2000}
          onChange={(event) => setContent(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }}
          placeholder="Nhập nội dung trao đổi…"
          value={content}
        />
        <button aria-label="Gửi tin nhắn" className="primary-button h-11 min-w-11 justify-center px-3" disabled={!content.trim() || sendMutation.isPending} type="submit">
          {sendMutation.isPending ? <Loader2 className="spin-icon" size={17} /> : <Send size={17} />}
          <span className="hidden sm:inline">Gửi</span>
        </button>
      </form>
    </section>
  );
}

function MessageAvatar({ name, photoUrl }: { name: string; photoUrl?: string | null }) {
  const [hasError, setHasError] = useState(false);
  const initials = name.trim().split(/\s+/).slice(-2).map((part) => Array.from(part)[0] ?? '').join('').toLocaleUpperCase('vi-VN') || 'K';

  return (
    <span aria-label={`Ảnh đại diện ${name}`} className="mb-0.5 grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-full border border-border bg-muted text-[11px] font-bold text-muted-foreground">
      {photoUrl && !hasError ? <img alt="" className="h-full w-full object-cover" onError={() => setHasError(true)} src={photoUrl} /> : initials}
    </span>
  );
}

function formatMessageTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(date);
}
