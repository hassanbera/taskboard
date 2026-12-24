import type { ReactNode } from 'react';
import { Kanban } from 'lucide-react';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog';
import { Alert, AlertDescription } from './ui/alert';
import { Skeleton } from './ui/skeleton';
export function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="workspace">
      <aside className="rail">
        <a className="rail-logo" href="/" aria-label="TaskBoard">
          <Kanban size={20} />
        </a>
        <span className="rail-name">TaskBoard</span>
      </aside>
      <main className="workspace-main">{children}</main>
    </div>
  );
}
export function Modal({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto bg-card sm:max-w-xl"
        aria-describedby={undefined}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}
export function Notice({ error, clear }: { error: string; clear: () => void }) {
  return error ? (
    <Alert variant="destructive" className="notice">
      <AlertDescription>{error}</AlertDescription>
      <Button variant="ghost" size="sm" type="button" onClick={clear}>
        Kapat
      </Button>
    </Alert>
  ) : null;
}
export function BoardSkeleton() {
  return (
    <div className="board" role="status" aria-label="Pano yükleniyor">
      {[3, 2, 2].map((cards, i) => (
        <div key={i} className="column">
          <div className="column-head">
            <Skeleton className="h-4 w-24" />
          </div>
          <div className="column-cards">
            {Array.from({ length: cards }, (_, j) => (
              <Skeleton key={j} className="h-16 w-full bg-card" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}
