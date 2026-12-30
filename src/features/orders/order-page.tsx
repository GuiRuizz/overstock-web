import { getRouteApi, Link } from '@tanstack/react-router'
import { CircleCheckIcon, ClockAlertIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import { api, ApiError, problemCode, request } from '@/api/client'
import { errorMessage } from '@/api/error-message'
import { ErrorAlert } from '@/components/error-alert'
import { LoadError } from '@/components/load-error'
import { LocationCode } from '@/components/location-code'
import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { useRoomOf } from '@/features/layout/room'
import { useSession } from '@/features/session/session'
import { formatDateTime, useWarehouseTimeZone } from '@/features/settings/stock-settings'
import { formatUnits } from '@/features/stock/quantity'
import { CompleteDialog, NotFoundDialog, PickDialog, ReturnDialog } from './order-dialogs'
import { OrderFloor } from './order-floor'
import { OrderStatus } from './order-status'
import {
  confirmPick,
  isFixed,
  useOrder,
  useOrderCommand,
  type Order,
  type OrderLine,
  type PickTask,
} from './orders'

const route = getRouteApi('/pedidos/$orderId')
const link = 'text-primary justify-self-start underline underline-offset-4'

export function OrderPage() {
  const { orderId } = route.useParams()
  const order = useOrder(orderId)
  const title = order.data ? `Pedido ${order.data.order.number}` : 'Pedido'
  return (
    <div className="grid gap-5">
      <title>{`${title} | Overstock`}</title>
      <Link to="/pedidos" className={link}>
        Voltar para os pedidos
      </Link>
      <h1>{title}</h1>
      {order.isPending && <p role="status">Carregando o pedido…</p>}
      <LoadError query={order} />
      {order.data && <Picking key={orderId} order={order.data} />}
    </div>
  )
}

function Picking({ order }: { order: Order }) {
  const { id, status } = order.order
  const { session, lines } = order
  const user = useSession().data?.user
  const timeZone = useWarehouseTimeZone()
  const mine = session !== null && session.pickerId === user?.id
  const [notice, setNotice] = useState('')
  const noticeLine = useRef<HTMLParagraphElement>(null)

  function done(message: string) {
    setNotice(message)
    // The button that was used may be gone, and the focus with it.
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) noticeLine.current?.focus({ preventScroll: true })
    })
  }

  const params = (key: string) => ({ path: { orderId: id }, header: { 'Idempotency-Key': key } })
  const start = useOrderCommand(
    (_: object, key) =>
      request(api.POST('/orders/{orderId}/picking/start', { params: params(key) })),
    () => done('Separação iniciada.'),
  )
  const release = useOrderCommand(
    (_: object, key) =>
      request(api.POST('/orders/{orderId}/picking/release', { params: params(key) })),
    () => done('Pedido liberado. O que já foi separado continua registrado.'),
  )
  const busyWith =
    problemCode(start.error) === 'picker_busy' && start.error instanceof ApiError
      ? start.error.problem?.orderId
      : undefined
  const pending = start.isPending || release.isPending
  const picked = lines.filter((line) => line.pickedUnits >= line.orderedUnits).length
  const reserved = lines.some((line) => isFixed(line) && line.tasks.length > 0)
  const complete = mine && picked === lines.length && !order.order.returnsPending

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <OrderStatus order={order.order} />
        <p className="text-muted-foreground">
          Recebido em {formatDateTime(order.order.importedAt, timeZone)}
        </p>
      </div>
      {session && (
        <p>
          {mine ? 'Você está separando este pedido' : `${session.pickerName} está separando este pedido`}{' '}
          desde {formatDateTime(session.startedAt, timeZone)}. Sem nenhuma ação, ele é liberado em{' '}
          {formatDateTime(session.expiresAt, timeZone)}.
        </p>
      )}
      {status === 'cancelled' && (
        <p className="notice">
          O pedido foi cancelado no ERP.
          {order.order.returnsPending && ' Devolva ao estoque o que já tinha sido separado.'}
        </p>
      )}
      {complete && (
        <p className="notice font-medium">Todos os itens foram separados. Conclua a separação.</p>
      )}
      <div className="flex flex-wrap gap-3 empty:hidden">
        {status === 'open' && (
          <Button aria-disabled={pending} onClick={() => !pending && start.mutate({})}>
            {start.isPending ? 'Iniciando…' : 'Começar a separar'}
          </Button>
        )}
        {mine && !reserved && <CompleteDialog order={order} onDone={done} />}
        {session && (mine || user?.role === 'admin') && (
          <Button
            variant="outline"
            aria-disabled={pending}
            onClick={() => !pending && release.mutate({})}
          >
            {mine ? 'Parar e liberar o pedido' : 'Liberar para outra pessoa'}
          </Button>
        )}
      </div>
      {mine && reserved && (
        <p className="text-muted-foreground">
          Para concluir, confirme antes “Peguei” ou “Não encontrei” em cada lugar.
        </p>
      )}
      {start.isError && (
        <div className="grid gap-2">
          <ErrorAlert>{errorMessage(start.error)}</ErrorAlert>
          {busyWith && (
            <Link to="/pedidos/$orderId" params={{ orderId: busyWith }} className={link}>
              Abrir o pedido que você está separando
            </Link>
          )}
        </div>
      )}
      {release.isError && <ErrorAlert>{errorMessage(release.error)}</ErrorAlert>}
      <p ref={noticeLine} role="status" tabIndex={-1} className="-my-2 min-h-6 font-medium outline-none">
        {notice}
      </p>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        {(status === 'open' || status === 'picking') && (
          <div className="min-w-0 lg:sticky lg:top-5">
            <OrderFloor lines={lines} />
          </div>
        )}
        <section aria-labelledby="order-lines" className="grid min-w-0 gap-3">
          <h2 id="order-lines">
            {status === 'cancelled' ? 'Itens' : `Itens: ${picked} de ${lines.length} separados`}
          </h2>
          {lines.length === 0 && <p>Este pedido não tem itens.</p>}
          <ol className="grid gap-3">
            {lines.map((line) => (
              <Line key={line.id} order={order} line={line} mine={mine} onDone={done} />
            ))}
          </ol>
        </section>
      </div>
    </>
  )
}

type LineProps = { order: Order; line: OrderLine; mine: boolean; onDone: (message: string) => void }

function Line({ order, line, mine, onDone }: LineProps) {
  const { id, status } = order.order
  const timeZone = useWarehouseTimeZone()
  const roomOf = useRoomOf()
  const task = line.tasks[0]
  const fixed = isFixed(line)
  const left = line.orderedUnits - line.pickedUnits
  const active = status === 'open' || status === 'picking'

  const pick = useOrderCommand(
    (body: Parameters<typeof confirmPick>[1], key) => confirmPick(id, body, key),
    (_, body) => onDone(`${line.skuCode}: ${formatUnits(body.units)} separadas.`),
  )
  const undo = useOrderCommand(
    ({ pickId }: { pickId: string }, key) =>
      request(
        api.POST('/orders/{orderId}/picks/{pickId}/undo', {
          params: { path: { orderId: id, pickId }, header: { 'Idempotency-Key': key } },
        }),
      ),
    () => onDone(`${line.skuCode}: retirada desfeita.`),
  )
  const again = useOrderCommand(
    (_: object, key) =>
      request(
        api.POST('/orders/{orderId}/picking/reallocate', {
          params: { path: { orderId: id }, header: { 'Idempotency-Key': key } },
        }),
      ),
    (after) =>
      onDone(
        after.lines.find((other) => other.id === line.id)?.missingUnits === 0
          ? `${line.skuCode}: unidades reservadas.`
          : `${line.skuCode}: ainda não há unidades livres para tudo.`,
      ),
  )
  const pending = pick.isPending || undo.isPending || again.isPending
  const error = pick.error ?? undo.error ?? again.error

  const take = (task: PickTask) => (
    <Button
      aria-label={fixed ? `Peguei ${formatUnits(task.units)} de ${task.location.code}` : undefined}
      aria-disabled={pending}
      onClick={() =>
        !pending && pick.mutate({ lineId: line.id, locationId: task.location.id, units: task.units })
      }
    >
      {pick.isPending && pick.variables.locationId === task.location.id
        ? 'Salvando…'
        : `Peguei ${formatUnits(task.units)}`}
    </Button>
  )

  return (
    <li aria-label={line.skuCode} className="panel grid gap-3 p-4">
      <div className="flex items-start gap-3">
        {line.photoUrl && (
          <img src={line.photoUrl} alt="" className="size-14 shrink-0 rounded-lg object-cover" />
        )}
        <div className="min-w-0 flex-1">
          <h3 className="break-words">{line.name ?? line.skuCode}</h3>
          <p className="text-muted-foreground break-words">
            {line.skuCode}
            {line.barcode && `, código de barras ${line.barcode}`}
          </p>
        </div>
        {left <= 0 && line.orderedUnits > 0 && (
          <StatusBadge icon={CircleCheckIcon} tone="success" label="Separado" />
        )}
      </div>

      {line.orderedUnits > 0 && (
        <p>
          {line.pickedUnits.toLocaleString('pt-BR')} de {formatUnits(line.orderedUnits)} no pedido
        </p>
      )}
      {(active ? line.tasks : []).map((task) => (
        <div key={task.location.id} className="bg-primary-soft grid gap-1 rounded-lg px-4 py-3">
          <p className="flex flex-wrap items-center gap-x-2 text-lg font-semibold">
            Pegar {formatUnits(task.units)} em{' '}
            <LocationCode code={task.location.code} room={roomOf(task.location.columnId)} />
          </p>
          <p className="text-sm">Visto lá em {formatDateTime(task.lastSeenAt, timeZone)}</p>
          {task.possiblyOutdated && (
            <p>
              <StatusBadge icon={ClockAlertIcon} tone="notice" label="Pode ter mudado de lugar" />
            </p>
          )}
          {fixed && mine && (
            <div className="mt-2 flex flex-wrap gap-2">
              {take(task)}
              {task.units > 1 && (
                <PickDialog
                  orderId={id}
                  line={line}
                  reserved={task}
                  onDone={onDone}
                  trigger={
                    <Button variant="outline" aria-label={`Peguei menos de ${task.location.code}`}>
                      Peguei menos
                    </Button>
                  }
                />
              )}
              <NotFoundDialog orderId={id} line={line} task={task} onDone={onDone} />
            </div>
          )}
        </div>
      ))}
      {active && line.missingUnits > 0 && !line.unresolved && (
        <div className="notice grid justify-items-start gap-2">
          <p>
            {line.missingUnits === 1 ? 'Falta' : 'Faltam'} {formatUnits(line.missingUnits)}: não há mais unidades livres registradas no
            armazém.
          </p>
          {mine && (
            <Button
              variant="outline"
              aria-disabled={pending}
              onClick={() => !pending && again.mutate({})}
            >
              {again.isPending ? 'Procurando…' : 'Procurar de novo'}
            </Button>
          )}
        </div>
      )}
      {active && line.locationUnknown && (
        <p className="notice">Não há lugar registrado para este produto. Procure e informe onde estava.</p>
      )}
      {active && line.unresolved && (
        <p className="notice">
          O SKU {line.skuCode} não existe no cadastro de produtos, então não dá para separá-lo aqui.
          Corrija no ERP.
        </p>
      )}
      {active && left > 0 && line.otherLocations.length > 0 && (
        <div className="text-sm">
          <p className="font-medium">
            {task
              ? 'Se não estiver lá, procure em:'
              : fixed
                ? 'Outros lugares do produto:'
                : 'Procure primeiro em:'}
          </p>
          <ul className="flex flex-wrap gap-x-4 gap-y-1">
            {line.otherLocations.map(({ location, recordedNow, lastSeenAt }) => (
              <li key={location.id}>
                <LocationCode code={location.code} room={roomOf(location.columnId)} /> (
                {recordedNow ? 'visto em' : 'já esteve lá, em'} {formatDateTime(lastSeenAt, timeZone)})
              </li>
            ))}
          </ul>
        </div>
      )}

      {mine && left > 0 && !line.unresolved && !fixed && (
        <div className="flex flex-wrap gap-2">
          {task && take(task)}
          <PickDialog
            orderId={id}
            line={line}
            onDone={onDone}
            trigger={
              task ? (
                <Button variant="outline">Outra quantidade ou lugar</Button>
              ) : (
                <Button>Informar o que peguei</Button>
              )
            }
          />
          {task && <NotFoundDialog orderId={id} line={line} task={task} onDone={onDone} />}
        </div>
      )}
      {line.returnUnits > 0 && (
        <div className="notice grid justify-items-start gap-2">
          <p>Há {formatUnits(line.returnUnits)} separadas a mais do que o pedido pede agora.</p>
          <ReturnDialog orderId={id} line={line} onDone={onDone} />
        </div>
      )}
      {error && <ErrorAlert>{errorMessage(error)}</ErrorAlert>}
      {mine && line.picks.length > 0 && (
        <ul aria-label={`Retiradas de ${line.skuCode}`} className="grid gap-2 text-sm">
          {line.picks.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-2">
              <span>
                {formatUnits(item.units)} {item.location ? `de ${item.location.code}` : 'de lugar não informado'}
              </span>
              <Button
                variant="outline"
                aria-label={`Desfazer retirada de ${formatUnits(item.units)} de ${line.skuCode}`}
                aria-disabled={pending}
                onClick={() => !pending && undo.mutate({ pickId: item.id })}
              >
                Desfazer
              </Button>
            </li>
          ))}
        </ul>
      )}
    </li>
  )
}
