import React from 'react';
import { PreviewInstance } from '../shared/PreviewInstance';
import { Preview5Auth } from './Auth';
import { Preview5Home } from './Home';
import { Preview5Landing } from './Landing';
import { Preview5Shell } from './Shell';
import './theme.css';

export const Preview5App: React.FC = () => (
  <PreviewInstance
    previewId="preview5"
    LandingComponent={Preview5Landing}
    AuthComponent={Preview5Auth}
    ShellComponent={Preview5Shell}
    HomeComponent={Preview5Home}
  />
);
export default Preview5App;
