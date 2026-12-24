import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Toaster } from "sonner";
import { BrandLogo } from "@/components/shared/BrandLogo";
import { UserMenu } from "@/components/shared/nav/UserMenu";
import { SearchLauncher } from "@/components/shared/nav/SearchLauncher";
import { HeaderScrollState } from "@/components/shared/nav/HeaderScrollState";
import { MobileNav } from "@/components/shared/nav/MobileNav";
import { MainNav } from "@/components/shared/MainNav";
import { NotificationBell } from "@/components/shared/NotificationBell";
import { GlobalSearch } from "@/components/shared/GlobalSearch";
import { QueryProvider } from "@/components/providers/query-provider";
import { SessionProvider } from "@/components/providers/session-provider";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getServerSession(authOptions);

  if (!session) {
    redirect("/login");
  }

  return (
    <SessionProvider session={session}>
    <QueryProvider>
    <div className="min-h-screen" style={{ backgroundColor: 'var(--brand-bg)' }}>
      <Toaster position="top-right" richColors closeButton />
      <header
        data-app-header
        className="sticky top-0 z-50 border-b border-(--brand-border)/40 shadow-lg backdrop-blur-md transition-[box-shadow,border-color] duration-200 ease-out data-[scrolled=true]:border-white/25 data-[scrolled=true]:shadow-[0_8px_24px_-4px_rgb(0_0_0/0.6)] motion-reduce:transition-none"
        style={{ backgroundColor: "color-mix(in srgb, var(--brand-surface) 88%, transparent)" }}
      >
        <HeaderScrollState />
        <div className="mx-auto max-w-[1600px] px-4 sm:px-6 lg:px-6 2xl:px-8">
          <div className="flex h-[72px] items-center gap-3 min-[1330px]:gap-4">
            <Link
              href="/dashboard"
              aria-label="WB CRM — ir para o dashboard"
              className="shrink-0 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-(--brand-accent-2)"
            >
              <BrandLogo className="h-8!" />
            </Link>
            <MainNav userRole={session.user?.role} />
            <div className="ml-auto flex shrink-0 items-center gap-2">
              <div className="hidden w-48 min-[1600px]:block">
                <GlobalSearch />
              </div>
              <SearchLauncher />
              <NotificationBell />
              <div className="hidden min-[1330px]:block">
                <UserMenu name={session.user?.name} email={session.user?.email} role={session.user?.role} />
              </div>
              <MobileNav userRole={session.user?.role} userName={session.user?.name} userEmail={session.user?.email} />
            </div>
          </div>
        </div>
      </header>
      <main>{children}</main>
    </div>
    </QueryProvider>
    </SessionProvider>
  );
}
