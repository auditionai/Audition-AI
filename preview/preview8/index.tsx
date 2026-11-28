import React from 'react';
import { PreviewInstance } from '../shared/PreviewInstance';
import { Preview8Auth } from './Auth';
import { Preview8Home } from './Home';
import { Preview8Landing } from './Landing';
import { Preview8Shell } from './Shell';
import './theme.css';

export const Preview8App: React.FC = () => (
  <PreviewInstance
    previewId="preview8"
    LandingComponent={Preview8Landing}
    AuthComponent={Preview8Auth}
    ShellComponent={Preview8Shell}
    HomeComponent={Preview8Home}
  />
);
export default Preview8App;
