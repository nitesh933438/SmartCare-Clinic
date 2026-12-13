import React from 'react';
import { MedicalElectricalSafetyProvider } from '../context/MedicalElectricalSafetyContext';
import { ElectricalSafetyPanels } from '../components/medicalElectricalSafety/ElectricalSafetyPanels';

export const ElectricalSafetyPage: React.FC = () => {
  return (
    <MedicalElectricalSafetyProvider>
      <div className="p-6 space-y-6 max-w-7xl mx-auto">
        <ElectricalSafetyPanels />
      </div>
    </MedicalElectricalSafetyProvider>
  );
};

export default ElectricalSafetyPage;
