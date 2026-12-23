import SearchPage from './pages/SearchPage.jsx';

export default [
  {
    path: '/search',
    element: <SearchPage />,
    permission: 'search.use',
  },
];

