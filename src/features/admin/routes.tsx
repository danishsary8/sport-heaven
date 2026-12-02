import { lazy } from 'react';
import type { RouteObject } from 'react-router';
import { NotFoundPage } from '../shell/NotFoundPage';
import { AdminLayout, AdminOnly } from './AdminLayout';

const pages = () => import('./pages');
const page = <K extends keyof Awaited<ReturnType<typeof pages>>>(name: K) => lazy(() => pages().then((m) => ({ default: m[name] as React.ComponentType })));

const OverviewPage = page('OverviewPage');
const AdminOrdersPage = page('AdminOrdersPage');
const AdminOrderPage = page('AdminOrderPage');
const StockPage = page('StockPage');
const ProductsPage = page('ProductsPage');
const ProductEditPage = page('ProductEditPage');
const NewProductPage = page('NewProductPage');
const PromotionsPage = page('PromotionsPage');
const HomeEditorPage = page('HomeEditorPage');
const TaxonomyPage = page('TaxonomyPage');
const CustomerPage = page('CustomerPage');
const ReportsPage = page('ReportsPage');
const ActivityPage = page('ActivityPage');
const ReorderPage = page('ReorderPage');
const ReviewsAdminPage = page('ReviewsAdminPage');
const DeliveryPage = page('DeliveryPage');
const SettingsPage = page('SettingsPage');
const UsersPage = page('UsersPage');
const QuestionsPage = page('QuestionsPage');
const ReturnsPage = page('ReturnsPage');
const HealthPage = page('HealthPage');
const LogsPage = page('LogsPage');

/** /admin and its pages. The layout and pages are one lazy chunk, loaded only by staff. */
export const adminRoutes: RouteObject = {
  path: 'admin',
  element: <AdminLayout />,
  children: [
    { index: true, element: <OverviewPage /> },
    { path: 'orders', element: <AdminOrdersPage /> },
    { path: 'orders/:number', element: <AdminOrderPage /> },
    { path: 'stock', element: <StockPage /> },
    { path: 'reorder', element: <ReorderPage /> },
    { path: 'reports', element: <ReportsPage /> },
    { path: 'products', element: <ProductsPage /> },
    { path: 'products/new', element: <NewProductPage /> },
    { path: 'products/:id', element: <ProductEditPage /> },
    { path: 'promotions', element: <PromotionsPage /> },
    { path: 'home', element: <HomeEditorPage /> },
    { path: 'brands-categories', element: <TaxonomyPage /> },
    { path: 'delivery', element: <DeliveryPage /> },
    { path: 'settings', element: <SettingsPage /> },
    { path: 'users', element: <UsersPage /> },
    { path: 'customers/:id', element: <CustomerPage /> },
    { path: 'questions', element: <QuestionsPage /> },
    { path: 'reviews', element: <ReviewsAdminPage /> },
    { path: 'returns', element: <ReturnsPage /> },
    { path: 'health', element: <HealthPage /> },
    { path: 'logs', element: <LogsPage /> },
    { path: 'activity', element: <ActivityPage /> },
    { path: '*', element: <NotFoundPage /> },
  ],
};

export { AdminOnly };
