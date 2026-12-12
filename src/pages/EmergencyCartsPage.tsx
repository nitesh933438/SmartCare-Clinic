import React from 'react';
import { EmergencyCartsRegistryPanel } from '../components/emergencyCarts/EmergencyCartsPanels';

export const EmergencyCartsPage: React.FC = () => {
  return (
    <div className="p-6 max-w-7xl mx-auto">
      <EmergencyCartsRegistryPanel />
    </div>
  );
};

export default EmergencyCartsPage;
