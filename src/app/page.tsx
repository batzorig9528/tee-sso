import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight, Building2, ChevronRight, KeyRound, LayoutGrid, ShieldCheck, UserRound } from 'lucide-react';
import { Avatar } from '@/components/display';
import { ServiceIcon } from '@/components/brand';
import { SiteHeader } from '@/components/site-header';
import { Badge, buttonVariants, Card, EmptyState, Select } from '@/components/ui';
import { getViewer } from '@/server/auth/viewer';
import { getMe, getMyServices } from '@/server/services/access';
import { cn } from '@/lib/utils';

export default async function HomePage({ searchParams }: { searchParams: Promise<{ org?: string }> }) {
  const viewer = await getViewer();
  if (!viewer) return <Landing />;

  const { org } = await searchParams;
  const me = await getMe(viewer.user.id);
  const selected = me.organizations.find((o) => o.id === org) ?? me.organizations[0] ?? null;
  const { data: services } = selected ? await getMyServices(viewer.user.id, selected.id) : { data: [] };
  const isAdmin = [...viewer.actor.global].some((p) => p.startsWith('platform.'));
  const categories = [...new Set(services.map((s) => s.category ?? 'other'))];

  const name = viewer.user.displayName ?? viewer.user.email ?? '';
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Өглөөний мэнд' : hour < 18 ? 'Өдрийн мэнд' : 'Оройн мэнд';
  const today = new Intl.DateTimeFormat('mn-MN', { dateStyle: 'full' }).format(new Date());

  return (
    <>
      <SiteHeader user={viewer.user} isAdmin={isAdmin} />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <section className="hero-dark relative overflow-hidden rounded-2xl p-6 text-white sm:p-8">
          <div className="tee-stripe absolute inset-x-0 top-0 h-1.5" aria-hidden />
          <Image src="/brand/tee-mark.svg" alt="" width={200} height={155} className="pointer-events-none absolute -right-4 -bottom-8 opacity-15 select-none" />
          <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex items-center gap-4">
              <Avatar name={name} size="xl" className="ring-4 ring-white/10" />
              <div>
                <p className="text-sm text-white/70">{greeting},</p>
                <h1 className="text-3xl font-bold tracking-tight">{name}</h1>
                <p className="mt-1 text-xs text-white/60">{today}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-end gap-3">
              {[
                { label: 'Нээлттэй сервис', value: services.length, icon: LayoutGrid },
                { label: 'Байгууллага', value: me.organizations.length, icon: Building2 },
              ].map((c) => (
                <div key={c.label} className="rounded-xl bg-white/10 px-4 py-2.5 backdrop-blur">
                  <p className="flex items-center gap-1.5 text-xs text-white/70">
                    <c.icon className="size-3.5" aria-hidden /> {c.label}
                  </p>
                  <p className="text-2xl font-bold tabular-nums">{c.value}</p>
                </div>
              ))}
              {me.organizations.length > 1 ? (
                <form className="flex items-end gap-2" action="/">
                  <label className="grid gap-1 text-xs text-white/70">
                    Байгууллага
                    <Select name="org" defaultValue={selected?.id} className="min-w-52 text-foreground">
                      {me.organizations.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name}
                        </option>
                      ))}
                    </Select>
                  </label>
                  <button type="submit" className={buttonVariants({ variant: 'default' })}>
                    Сонгох
                  </button>
                </form>
              ) : selected ? (
                <Badge tone="yellow" className="mb-1 bg-tee-yellow text-tee-ink">
                  <Building2 className="size-3.5" aria-hidden /> {selected.name}
                </Badge>
              ) : null}
            </div>
          </div>
        </section>

        <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_280px]">
          <section aria-labelledby="services-heading">
            <h2 id="services-heading" className="mb-4 flex items-center gap-2 text-lg font-semibold">
              <LayoutGrid className="size-5 text-tee-yellow" aria-hidden /> Миний сервисүүд
            </h2>
            {!selected ? (
              <EmptyState title="Та одоогоор ямар нэг байгууллагад харьяалагдаагүй байна">
                Байгууллагын админ тань таныг нэмсний дараа сервисүүд энд харагдана.
              </EmptyState>
            ) : services.length === 0 ? (
              <EmptyState title="Танд нээлттэй сервис алга байна">Эрх олгогдсон үед энд автоматаар нэмэгдэнэ.</EmptyState>
            ) : (
              categories.map((cat) => (
                <div key={cat} className="mb-8">
                  {categories.length > 1 ? (
                    <h3 className="mb-3 text-xs font-semibold tracking-wider text-muted-foreground uppercase">{cat}</h3>
                  ) : null}
                  <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {services
                      .filter((s) => (s.category ?? 'other') === cat)
                      .map((s) => (
                        <li key={s.code}>
                          {/* Plain link to the configured launch URL — never a token in the URL. */}
                          <a
                            href={s.launchUrl}
                            rel="noopener"
                            className="card-hover group flex h-full flex-col gap-4 rounded-xl border bg-card p-5 shadow-sm focus-visible:outline-2 focus-visible:outline-tee-yellow"
                          >
                            <div className="flex items-start justify-between">
                              <ServiceIcon iconKey={s.iconKey} seed={s.code} className="size-12 [&_svg]:size-6" />
                              <ArrowUpRight className="size-5 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground" aria-hidden />
                            </div>
                            <div>
                              <p className="font-semibold">{s.name}</p>
                              {s.description ? <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{s.description}</p> : null}
                            </div>
                            <p className="mt-auto truncate border-t pt-3 font-mono text-xs text-muted-foreground">{new URL(s.launchUrl).host}</p>
                          </a>
                        </li>
                      ))}
                  </ul>
                </div>
              ))
            )}
          </section>

          <aside className="grid content-start gap-4">
            <Card className="p-5">
              <h2 className="mb-3 text-sm font-semibold">Миний бүртгэл</h2>
              <ul className="grid gap-1 text-sm">
                {[
                  { href: '/account', icon: UserRound, label: 'Профайл ба төхөөрөмжүүд' },
                  ...(isAdmin ? [{ href: '/admin', icon: ShieldCheck, label: 'Удирдлагын хэсэг' }] : []),
                ].map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className="flex items-center justify-between rounded-lg px-2 py-2 hover:bg-secondary">
                      <span className="flex items-center gap-2">
                        <l.icon className="size-4 text-tee-yellow" aria-hidden /> {l.label}
                      </span>
                      <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
            <Card className="p-5 text-sm">
              <h2 className="mb-2 flex items-center gap-2 font-semibold">
                <KeyRound className="size-4 text-tee-blue" aria-hidden /> Нэг нэвтрэлт
              </h2>
              <p className="text-muted-foreground">Энд харагдах бүх сервис рүү дахин нууц үг оруулалгүй орно. Гарах үед бүх сервисээс зэрэг гарна.</p>
            </Card>
          </aside>
        </div>
      </main>
    </>
  );
}

function Landing() {
  return (
    <>
      <SiteHeader user={null} />
      <main className="hero-glow">
        <section className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:py-24">
          <div>
            <Badge tone="yellow">tee.education</Badge>
            <h1 className="mt-4 text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
              Нэг бүртгэлээр <span className="text-[#c48f00]">бүх сервис</span>
            </h1>
            <p className="mt-4 max-w-xl text-lg text-muted-foreground">
              TEE Education-ийн сургалтын систем, шалгалт болон бусад сервист нэг удаа нэвтэрч, эрхтэй бүх зүйлээ нэг дороос нээнэ.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/auth/login" className={cn(buttonVariants({ size: 'lg' }))}>
                <KeyRound aria-hidden /> Нэвтрэх
              </Link>
            </div>
            <ul className="mt-10 grid gap-3 text-sm sm:grid-cols-3">
              {[
                { icon: KeyRound, text: 'Нэг нэвтрэлт (SSO)', tone: 'text-tee-blue' },
                { icon: ShieldCheck, text: 'Эрхийн төвлөрсөн удирдлага', tone: 'text-tee-green' },
                { icon: LayoutGrid, text: 'Динамик сервисийн жагсаалт', tone: 'text-tee-red' },
              ].map(({ icon: Icon, text, tone }) => (
                <li key={text} className="flex items-center gap-2 font-medium">
                  <Icon className={cn('size-5', tone)} aria-hidden /> {text}
                </li>
              ))}
            </ul>
          </div>
          <Card className="relative mx-auto w-full max-w-md overflow-hidden p-8">
            <div className="tee-stripe absolute inset-x-0 top-0 h-1.5" aria-hidden />
            <Image src="/brand/tee-mark.svg" alt="" width={356} height={276} className="mx-auto h-44 w-auto" priority />
            <p className="mt-6 text-center text-sm text-muted-foreground">The Essential Engineering Education</p>
          </Card>
        </section>
      </main>
    </>
  );
}
