import React from 'react';
import { PreviewInstance } from '../shared/PreviewInstance';
import { Preview6Auth } from './Auth';
import { Preview6Home } from './Home';
import { Preview6Landing } from './Landing';
import { Preview6Shell } from './Shell';
import './theme.css';

export const Preview6App: React.FC = () => (
  <PreviewInstance
    previewId="preview6"
    LandingComponent={Preview6Landing}
    AuthComponent={Preview6Auth}
    ShellComponent={Preview6Shell}
    HomeComponent={Preview6Home}
  />
);
export default Preview6App;
