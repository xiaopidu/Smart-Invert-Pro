import React from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { HistogramData } from '../types';

interface HistogramProps {
  data: HistogramData[];
}

const Histogram: React.FC<HistogramProps> = ({ data }) => {
  if (data.length === 0) return null;

  return (
    <div className="h-32 w-full mt-4 bg-white p-2 rounded-lg border border-gray-200 shadow-sm">
      <p className="text-xs text-gray-500 mb-1 font-medium">Brightness Distribution (Processed)</p>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data}>
          <XAxis hide dataKey="value" />
          <YAxis hide />
          <Tooltip 
            labelFormatter={(value) => `Brightness: ${value}`} 
            formatter={(value: number) => [`${value} pixels`, 'Count']}
          />
          <Bar dataKey="count" fill="#3b82f6" radius={[2, 2, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

export default Histogram;
