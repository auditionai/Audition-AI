import React from 'react';
import { PreviewInstance } from '../shared/PreviewInstance';
import { Preview1Auth } from './Auth';
import { Preview1Home } from './Home';
import { Preview1Landing } from './Landing';
import { Preview1Shell } from './Shell';
import './theme.css';

export const Preview1App: React.FC = () => (
  <PreviewInstance
    previewId="preview1"
    LandingComponent={Preview1Landing}
    AuthComponent={Preview1Auth}
    ShellComponent={Preview1Shell}
    HomeComponent={Preview1Home}
  />
);
export default Preview1App;
