import React from 'react';
import { EmergencyCoordinationPanels } from '../components/emergencyCoordination/EmergencyCoordinationPanels';

export const EmergencyCoordinationPage: React.FC = () => {
  return (
    <div className="p-6 max-w-7xl mx-auto">
      <EmergencyCoordinationPanels />
    </div>
  );
};

export default EmergencyCoordinationPage;
