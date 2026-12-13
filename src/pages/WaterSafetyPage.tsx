import React from 'react';
import { WaterSafetyProvider } from '../context/WaterSafetyContext';
import { WaterSafetyPanels } from '../components/waterSafety/WaterSafetyPanels';

export const WaterSafetyPage: React.FC = () => {
  return (
    <WaterSafetyProvider>
      <div className="p-6 space-y-6 max-w-7xl mx-auto">
        <WaterSafetyPanels />
      </div>
    </WaterSafetyProvider>
  );
};

export default WaterSafetyPage;
