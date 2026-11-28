import React from 'react';
import { PreviewInstance } from '../shared/PreviewInstance';
import { Preview7Auth } from './Auth';
import { Preview7Home } from './Home';
import { Preview7Landing } from './Landing';
import { Preview7Shell } from './Shell';
import './theme.css';

export const Preview7App: React.FC = () => (
  <PreviewInstance
    previewId="preview7"
    LandingComponent={Preview7Landing}
    AuthComponent={Preview7Auth}
    ShellComponent={Preview7Shell}
    HomeComponent={Preview7Home}
  />
);
export default Preview7App;
