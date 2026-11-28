import React from 'react';
import { PreviewInstance } from '../shared/PreviewInstance';
import { Preview3Auth } from './Auth';
import { Preview3Home } from './Home';
import { Preview3Landing } from './Landing';
import { Preview3Shell } from './Shell';
import './theme.css';

export const Preview3App: React.FC = () => (
  <PreviewInstance
    previewId="preview3"
    LandingComponent={Preview3Landing}
    AuthComponent={Preview3Auth}
    ShellComponent={Preview3Shell}
    HomeComponent={Preview3Home}
  />
);
export default Preview3App;
