import './App.css'
import type { Route } from './app/router'
import { useRoute } from './app/useHashRoute'
import { Layout } from './components/Layout'
import { BookFormPage } from './pages/BookFormPage'
import { BookDetailPage, BooksPage } from './pages/BooksPage'
import { ConsignmentPage } from './pages/ConsignmentPage'
import { DashboardPage } from './pages/DashboardPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { PartnerFormPage } from './pages/PartnerFormPage'
import { PartnerDetailPage, PartnersPage } from './pages/PartnersPage'
import { ReportsPage } from './pages/ReportsPage'
import { VoucherDetailPage } from './pages/VoucherDetailPage'
import { VoucherFormPage } from './pages/VoucherFormPage'
import { VouchersPage } from './pages/VouchersPage'

function Page({ route }: { route: Route }) {
  switch (route.name) {
    case 'dashboard':
      return <DashboardPage />
    case 'vouchers':
      return <VouchersPage />
    case 'voucherNew':
      return <VoucherFormPage key={route.kind} kind={route.kind} />
    case 'voucherDetail':
      return <VoucherDetailPage key={route.id} id={route.id} />
    case 'consignment':
      return <ConsignmentPage />
    case 'reports':
      return <ReportsPage />
    case 'books':
      return <BooksPage />
    case 'bookDetail':
      return <BookDetailPage key={route.id} id={route.id} />
    case 'bookForm':
      return <BookFormPage key={route.id ?? 'new'} id={route.id} />
    case 'partners':
      return <PartnersPage />
    case 'partnerDetail':
      return <PartnerDetailPage key={route.id} id={route.id} />
    case 'partnerForm':
      return <PartnerFormPage key={route.id ?? 'new'} id={route.id} />
    case 'notFound':
      return <NotFoundPage path={route.path} />
  }
}

function App({ onResetData }: { onResetData?: () => void }) {
  const route = useRoute()
  return (
    <Layout route={route} onResetData={onResetData}>
      <Page route={route} />
    </Layout>
  )
}

export default App
