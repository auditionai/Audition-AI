import React from 'react';
import { PreviewInstance } from '../shared/PreviewInstance';
import { Preview2Auth } from './Auth';
import { Preview2Home } from './Home';
import { Preview2Landing } from './Landing';
import { Preview2Shell } from './Shell';
import './theme.css';

export const Preview2App: React.FC = () => (
  <PreviewInstance
    previewId="preview2"
    LandingComponent={Preview2Landing}
    AuthComponent={Preview2Auth}
    ShellComponent={Preview2Shell}
    HomeComponent={Preview2Home}
  />
);
export default Preview2App;
