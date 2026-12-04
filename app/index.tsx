import React from 'react';
import { PreviewInstance } from '../preview/shared/PreviewInstance';
import { Preview10Auth } from './Auth';
import { Preview10Home } from './Home';
import { Preview10Landing } from './Landing';
import { Preview10Shell } from './Shell';
import './theme.css';

export const Preview10App: React.FC = () => (
  <PreviewInstance
    previewId="preview10"
    LandingComponent={Preview10Landing}
    AuthComponent={Preview10Auth}
    ShellComponent={Preview10Shell}
    HomeComponent={Preview10Home}
  />
);
export default Preview10App;
