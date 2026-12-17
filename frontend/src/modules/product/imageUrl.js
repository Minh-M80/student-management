const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const backendOrigin = apiUrl.replace(/\/api\/?$/, '');

export function productImageUrl(pathImage) {
  if (!pathImage) return undefined;
  if (/^https?:\/\//i.test(pathImage)) return pathImage;
  if (pathImage.startsWith('/uploads/')) return `${backendOrigin}${pathImage}`;
  return pathImage;
}

