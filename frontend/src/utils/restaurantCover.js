const COVERS = [
  { emoji: '🍛', from: '#c2410c', to: '#f59e0b' },
  { emoji: '🥘', from: '#9a3412', to: '#ea580c' },
  { emoji: '🫓', from: '#b45309', to: '#fbbf24' },
  { emoji: '🍲', from: '#7c2d12', to: '#fb923c' },
  { emoji: '🥗', from: '#3f6212', to: '#84cc16' },
  { emoji: '🍜', from: '#9f1239', to: '#fb7185' },
  { emoji: '🍚', from: '#155e75', to: '#22d3ee' },
  { emoji: '🫖', from: '#365314', to: '#a3e635' }
];

export const restaurantCover = (name = '') => {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash + name.charCodeAt(i) * (i + 1)) % COVERS.length;
  }
  return COVERS[hash];
};
