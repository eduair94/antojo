'use client';

import { CircleCheck, LoaderCircle } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ChoicePills } from '@/components/search/form-fields';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { track } from '@/lib/analytics';
import { detailProblem, problemsFor, REPORT_DETAIL_MAX, REPORT_PROBLEMS, type ReportLine, type ReportProblem } from '@/lib/reports';

/** What the report is about. */
export type ReportTarget =
  /** One line of a dish's list: a product of one place. */
  | { kind: 'line'; line: ReportLine; place: string; dish?: string }
  /** The page of a dish: its category, description or photo. */
  | { kind: 'dish'; dish: string; name: string }
  /** A whole menu: the form asks which product first. */
  | { kind: 'menu'; seller: string; place: string; sections: readonly (readonly [string, readonly Pick<ReportLine, 'id' | 'name' | 'price'>[]])[] };

type Phase = { name: 'form' } | { name: 'sending' } | { name: 'done'; id: string };

/** The form of "Reportar un error" (lazy chunk, opened by ReportButton). Anonymous: it asks for no address. */
export default function ReportDialog({ target, open, onOpenChange }: { target: ReportTarget; open: boolean; onOpenChange: (open: boolean) => void }) {
  const id = useId();
  const [problem, setProblem] = useState<ReportProblem | ''>('');
  const [product, setProduct] = useState('');
  const [detail, setDetail] = useState('');
  const [website, setWebsite] = useState('');
  const [phase, setPhase] = useState<Phase>({ name: 'form' });
  const [error, setError] = useState<string | null>(null);
  const openedAt = useRef(0);
  const thanksRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (open) openedAt.current = Date.now();
  }, [open]);

  // The quick view keeps one button while it goes from a line to the next: what was written was about the other one.
  const about = target.kind === 'line' ? target.line.id : target.kind === 'dish' ? target.dish : target.seller;
  useEffect(() => {
    setProblem('');
    setProduct('');
    setDetail('');
    setError(null);
    setPhase({ name: 'form' });
  }, [about]);

  useEffect(() => {
    if (phase.name === 'done') thanksRef.current?.focus();
  }, [phase.name]);

  function changeOpen(next: boolean) {
    if (!next && phase.name === 'done') {
      setProblem('');
      setProduct('');
      setDetail('');
      setPhase({ name: 'form' });
    }
    onOpenChange(next);
  }

  function lineOf(): ReportLine | undefined {
    if (target.kind === 'line') return target.line;
    if (target.kind === 'dish') return undefined;
    const item = target.sections.flatMap(([, items]) => items).find((candidate) => candidate.id === product);
    return item && { id: item.id, name: item.name, price: item.price, seller: target.seller };
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (phase.name === 'sending') return;
    const line = lineOf();
    if (target.kind === 'menu' && !line) return setError('Elegí el producto.');
    if (!problem) return setError('Elegí qué está mal.');
    const wrong = detailProblem(problem, detail);
    if (wrong) return setError(wrong);
    setError(null);
    setPhase({ name: 'sending' });
    try {
      const response = await fetch('/api/reportes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          problem,
          path: window.location.pathname,
          dish: target.kind === 'menu' ? undefined : target.dish,
          line,
          detail: detail.trim() || undefined,
          website,
          elapsedMs: Date.now() - openedAt.current,
        }),
      });
      const body = (await response.json().catch(() => ({}))) as { ok?: boolean; id?: string; error?: string };
      if (!response.ok || !body.ok || !body.id) {
        setError(body.error || 'No pudimos enviar tu reporte. Probá de nuevo en un minuto.');
        setPhase({ name: 'form' });
        return;
      }
      track({ name: 'product_report', params: { problem, target: target.kind } });
      setPhase({ name: 'done', id: body.id });
    } catch {
      setError('No pudimos enviar tu reporte. Revisá tu conexión y probá de nuevo.');
      setPhase({ name: 'form' });
    }
  }

  const asks = problem ? REPORT_PROBLEMS[problem] : null;
  const sending = phase.name === 'sending';
  const subject = target.kind === 'line' ? `${target.line.name}, en ${target.place}` : target.kind === 'dish' ? target.name : `Carta de ${target.place}`;

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent
        className="max-h-[90dvh] gap-5 overflow-y-auto p-5 sm:max-w-lg"
        // The quick view under it goes to another line with the arrow keys: typing here must not.
        onKeyDown={(event) => event.stopPropagation()}
      >
        {phase.name === 'done' ? (
          <div className="space-y-4 pt-2">
            <DialogHeader className="pr-10">
              <CircleCheck className="size-8 text-primary" aria-hidden="true" />
              <DialogTitle ref={thanksRef} tabIndex={-1} className="font-heading text-xl outline-none">
                ¡Gracias! Lo recibimos.
              </DialogTitle>
              <DialogDescription>
                Tu número de reporte es <strong className="tabular font-semibold text-foreground">{phase.id}</strong>. Lo comparamos con la carta del local en las próximas horas.
              </DialogDescription>
            </DialogHeader>
            <div className="flex justify-end">
              <Button onClick={() => changeOpen(false)}>Cerrar</Button>
            </div>
          </div>
        ) : (
          <>
            <DialogHeader className="pr-10">
              <DialogTitle className="font-heading text-xl">Reportar un error</DialogTitle>
              <DialogDescription className="break-words">{subject}</DialogDescription>
            </DialogHeader>
            <form className="space-y-5" onSubmit={submit} noValidate>
              {target.kind === 'menu' ? (
                <div className="space-y-1.5">
                  <label htmlFor={`${id}-product`} className="text-sm font-medium">
                    ¿Qué producto?
                  </label>
                  <NativeSelect id={`${id}-product`} value={product} onChange={(event) => setProduct(event.target.value)}>
                    <option value="">Elegí un producto de la carta</option>
                    {target.sections.map(([section, items]) => (
                      <optgroup key={section} label={section}>
                        {items.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </NativeSelect>
                </div>
              ) : null}

              <ChoicePills
                name={`${id}-problem`}
                legend="¿Qué está mal?"
                options={problemsFor(target.kind === 'dish' ? 'dish' : 'line').map((value) => ({ value, label: REPORT_PROBLEMS[value].label }))}
                value={problem}
                onValueChange={(value) => {
                  setProblem(value as ReportProblem);
                  setError(null);
                }}
              />

              <div className="space-y-1.5">
                <label htmlFor={`${id}-detail`} className="text-sm font-medium">
                  {asks?.ask ?? '¿Qué debería decir?'} {problem === 'otro' ? null : <span className="font-normal text-muted-foreground">(opcional)</span>}
                </label>
                <Textarea
                  id={`${id}-detail`}
                  name="detail"
                  rows={3}
                  maxLength={REPORT_DETAIL_MAX}
                  value={detail}
                  onChange={(event) => setDetail(event.target.value)}
                  placeholder={asks?.placeholder ?? REPORT_PROBLEMS.plato.placeholder}
                  aria-describedby={`${id}-hint`}
                  className="min-h-20 resize-y"
                />
                <p id={`${id}-hint`} className="text-xs text-muted-foreground">
                  El reporte es anónimo: no escribas tus datos. Una IA lo compara con la carta que publica el local y corrige lo que la carta confirma.
                </p>
              </div>

              {/* Honeypot: hidden from people and assistive technology; bots fill it in. */}
              <div aria-hidden="true" className="sr-only">
                <label>
                  Sitio web
                  <input type="text" name="website" tabIndex={-1} autoComplete="off" value={website} onChange={(event) => setWebsite(event.target.value)} />
                </label>
              </div>

              <p role="alert" className="text-sm font-medium text-destructive empty:hidden">
                {error ?? ''}
              </p>

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button type="button" variant="ghost" onClick={() => changeOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit" variant="ember" disabled={sending}>
                  {sending ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : null}
                  {sending ? 'Enviando…' : 'Enviar reporte'}
                </Button>
              </div>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
