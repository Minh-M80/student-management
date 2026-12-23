import ProductPage from './pages/ProductPage.jsx';

export default [{
  path: '/products',
  element: <ProductPage />,
  permission: 'product.read',
}];

