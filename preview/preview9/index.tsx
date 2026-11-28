import React from 'react';
import { PreviewInstance } from '../shared/PreviewInstance';
import { Preview9Auth } from './Auth';
import { Preview9Home } from './Home';
import { Preview9Landing } from './Landing';
import { Preview9Shell } from './Shell';
import './theme.css';

export const Preview9App: React.FC = () => (
  <PreviewInstance
    previewId="preview9"
    LandingComponent={Preview9Landing}
    AuthComponent={Preview9Auth}
    ShellComponent={Preview9Shell}
    HomeComponent={Preview9Home}
  />
);
export default Preview9App;
