import React from 'react';
import { Icons } from '../../components/Icons';
import type { PreviewNavItem } from './NavItems';

export const NavIcon: React.FC<{ name: PreviewNavItem['iconName']; size?: number }> = ({ name, size = 17 }) => {
  switch (name) {
    case 'Home': return <Icons.Home size={size} />;
    case 'Image': return <Icons.Image size={size} />;
    case 'Video': return <Icons.Video size={size} />;
    case 'Music': return <Icons.Sparkles size={size} />;
    case 'BookOpen': return <Icons.BookOpen size={size} />;
    case 'Coins': return <Icons.Gem size={size} />;
    case 'History': return <Icons.Clock size={size} />;
    case 'User': return <Icons.User size={size} />;
    case 'Shield': return <Icons.Shield size={size} />;
    default: return <Icons.Home size={size} />;
  }
};
