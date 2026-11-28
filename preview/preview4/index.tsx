import React from 'react';
import { PreviewInstance } from '../shared/PreviewInstance';
import { Preview4Auth } from './Auth';
import { Preview4Home } from './Home';
import { Preview4Landing } from './Landing';
import { Preview4Shell } from './Shell';
import './theme.css';

export const Preview4App: React.FC = () => (
  <PreviewInstance
    previewId="preview4"
    LandingComponent={Preview4Landing}
    AuthComponent={Preview4Auth}
    ShellComponent={Preview4Shell}
    HomeComponent={Preview4Home}
  />
);
export default Preview4App;
