import { useState, useEffect } from 'react';

// API base URL - Use proxy in development
const API_BASE_URL = '/api'; // Always use API proxy

const FileSentToLoginSection = ({ lead, onClose, onUpdate }) => {
  const [status, setStatus] = useState('pending');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [loginResponse, setLoginResponse] = useState(null);
  
  // New state for department and user selection
  const [departments, setDepartments] = useState([]);
  const [selectedDepartment, setSelectedDepartment] = useState('');
  const [usersInDepartment, setUsersInDepartment] = useState([]);
  const [selectedUser, setSelectedUser] = useState('');
  const [loadingDepartments, setLoadingDepartments] = useState(false);
  const [loadingUsers, setLoadingUsers] = useState(false);
  
  // Fetch departments on component mount
  useEffect(() => {
    const fetchDepartments = async () => {
      try {
        setLoadingDepartments(true);
        const userId = localStorage.getItem('userId');
        const response = await fetch(`${API_BASE_URL}/departments?user_id=${userId}`, {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('token')}`
          }
        });

        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }

        const data = await response.json();
        setDepartments(data);
        
        // Find login department if it exists and select it by default
        const loginDept = data.find(dept => dept.name.toLowerCase().includes('login'));
        if (loginDept) {
          setSelectedDepartment(loginDept._id);
        }
      } catch (error) {
        console.error('Error fetching departments:', error);
      } finally {
        setLoadingDepartments(false);
      }
    };

    fetchDepartments();
  }, []);

  // Fetch users when department is selected
  useEffect(() => {
    const fetchUsersInDepartment = async () => {
      if (!selectedDepartment) {
        setUsersInDepartment([]);
        setSelectedUser('');
        return;
      }

      try {
        setLoadingUsers(true);
        const userId = localStorage.getItem('userId');
        const response = await fetch(`${API_BASE_URL}/users?department_id=${selectedDepartment}`, {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('token')}`
          }
        });

        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }

        const data = await response.json();
        setUsersInDepartment(data);
        
        // Select the first user by default if available
        if (data.length > 0) {
          setSelectedUser(data[0]._id);
        } else {
          setSelectedUser('');
        }
      } catch (error) {
        console.error('Error fetching users in department:', error);
      } finally {
        setLoadingUsers(false);
      }
    };

    fetchUsersInDepartment();
  }, [selectedDepartment]);

  const handleSendToLogin = async () => {
    if (!lead?._id) {
      setStatus('error');
      setMessage('No lead ID available');
      return;
    }
    
    if (!selectedDepartment) {
      setStatus('error');
      setMessage('Please select a department');
      return;
    }

    setLoading(true);
    setMessage('Sending lead data to Login CRM...');

    try {
      const userId = localStorage.getItem('userId');
      
      // Using the specialized login endpoint to properly handle sending lead to login department
      const apiUrl = `${API_BASE_URL}/lead-login/send-to-login-department/${lead._id}?user_id=${userId}`;
      
      // Create an activity for the file sent to login action
      const activityUrl = `${API_BASE_URL}/leads/${lead._id}/activities?user_id=${userId}`;
      
      // First send the lead to login department using the specialized endpoint
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify({
          department_id: selectedDepartment,
          assigned_user_id: selectedUser || null
        })
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      
      // Then create an activity record for this action
      const activityResponse = await fetch(activityUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify({
          lead_id: lead._id,
          user_id: userId,
          activity_type: 'file_sent_to_login',
          description: 'File sent to login',
          details: {
            form_type: 'login',
            login_status: 'sent',
            timestamp: new Date().toISOString(),
            department_id: selectedDepartment,
            assigned_user_id: selectedUser || null
          }
        })
      });
      
      // Wait for activity creation response
      if (!activityResponse.ok) {
        console.warn('Activity creation failed, but lead was updated successfully');
      }
      
      setLoginResponse(data);
      setStatus('success');
      setMessage('Lead successfully sent to Login CRM!');
      
      // Update lead status in local storage to track which leads have been sent to login
      const sentLeads = JSON.parse(localStorage.getItem('sentToLoginLeads') || '[]');
      if (!sentLeads.includes(lead._id)) {
        sentLeads.push(lead._id);
        localStorage.setItem('sentToLoginLeads', JSON.stringify(sentLeads));
      }
      
      // Update lead data with file_sent_to_login flag and department/user info
      if (onUpdate) {
        onUpdate({
          ...lead,
          file_sent_to_login: true,
          login_department_sent_date: new Date().toISOString(),
          login_department_id: selectedDepartment,
          login_assigned_user_id: selectedUser || null
        });
      }
      
    } catch (error) {
      console.error('Error sending lead to Login CRM:', error);
      setStatus('error');
      setMessage(`Failed to send lead to Login CRM: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
      <div className="bg-gradient-to-b from-gray-900 to-black p-4 rounded-xl shadow-2xl max-w-lg w-full border border-cyan-800">
        <h2 className="text-lg font-bold text-cyan-400 mb-3">Send Lead to Login CRM</h2>
        
        {status === 'pending' && (
          <>
            <p className="text-white text-base mb-3">
              You are about to send lead information for <span className="font-bold text-cyan-300">{lead?.first_name} {lead?.last_name}</span> to the Login CRM.
            </p>
            
            <div className="bg-gray-800 p-2 rounded-lg mb-3 border border-gray-700">
              <h3 className="text-base font-bold text-cyan-300 mb-1">Lead Summary</h3>
              <ul className="space-y-0 text-gray-300 text-sm">
                <li><span className="font-medium text-gray-400">Name:</span> {lead?.first_name} {lead?.last_name}</li>
                <li><span className="font-medium text-gray-400">Mobile:</span> {lead?.mobile_number || lead?.phone}</li>
                <li><span className="font-medium text-gray-400">Email:</span> {lead?.email || 'N/A'}</li>
                <li><span className="font-medium text-gray-400">Loan Type:</span> {lead?.loan_type_name || lead?.loan_type || 'N/A'}</li>
              </ul>
            </div>
            
            <div className="bg-gray-800 p-2 rounded-lg mb-3 border border-gray-700">
              <h3 className="text-base font-bold text-cyan-300 mb-1">Select Department & User</h3>
              
              <div className="mb-2">
                <label className="block text-gray-400 mb-1 font-medium text-sm">Department</label>
                <select 
                  className="w-full bg-gray-900 border border-gray-700 text-white p-1.5 rounded-md focus:outline-none focus:ring-2 focus:ring-cyan-500 text-sm"
                  value={selectedDepartment}
                  onChange={(e) => setSelectedDepartment(e.target.value)}
                  disabled={loadingDepartments}
                >
                  <option value="">Select Department</option>
                  {Array.isArray(departments) && departments.map(dept => (
                    <option key={dept._id} value={dept._id}>{dept.name}</option>
                  ))}
                </select>
                {loadingDepartments && (
                  <p className="text-gray-400 mt-1 text-xs">Loading departments...</p>
                )}
              </div>
              
              {selectedDepartment && (
                <div className="mb-1">
                  <label className="block text-gray-400 mb-1 font-medium text-sm">User</label>
                  <select 
                    className="w-full bg-gray-900 border border-gray-700 text-white p-1.5 rounded-md focus:outline-none focus:ring-2 focus:ring-cyan-500 text-sm"
                    value={selectedUser}
                    onChange={(e) => setSelectedUser(e.target.value)}
                    disabled={loadingUsers || usersInDepartment.length === 0}
                  >
                    <option value="">Select User</option>
                    {usersInDepartment.map(user => (
                      <option key={user._id} value={user._id}>{user.first_name} {user.last_name}</option>
                    ))}
                  </select>
                  {loadingUsers && (
                    <p className="text-gray-400 mt-1 text-xs">Loading users...</p>
                  )}
                  {!loadingUsers && usersInDepartment.length === 0 && (
                    <p className="text-yellow-500 mt-1 text-sm">No users found in this department</p>
                  )}
                </div>
              )}
            </div>
            
            <div className="flex justify-end space-x-3">
              <button 
                onClick={onClose}
                className="px-3 py-1.5 bg-gray-700 text-white rounded-lg hover:bg-gray-600 transition text-sm"
              >
                Cancel
              </button>
              <button 
                onClick={handleSendToLogin}
                disabled={loading || !selectedDepartment}
                className={`px-3 py-1.5 rounded-lg text-white transition text-sm ${loading || !selectedDepartment
                  ? 'bg-gray-600 cursor-not-allowed' 
                  : 'bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-blue-600 hover:to-cyan-500'}`}
              >
                {loading ? 'Sending...' : 'Send to Login CRM'}
              </button>
            </div>
          </>
        )}

        {status === 'success' && (
          <>
            <div className="bg-green-900/30 border border-green-700 rounded-lg p-2 mb-3">
              <div className="flex items-center">
                <svg className="w-4 h-4 text-green-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"></path>
                </svg>
                <p className="text-green-400 font-medium text-base">{message}</p>
              </div>
            </div>
            
            {loginResponse && (
              <div className="bg-gray-800 p-2 rounded-lg mb-3 border border-gray-700">
                <h3 className="text-base font-bold text-cyan-300 mb-1">Login CRM Details</h3>
                <p className="text-gray-300 text-sm">
                  Lead successfully transferred to Login CRM system.
                </p>
                <p className="text-gray-300 text-sm">
                  Department: {departments.find(d => d._id === selectedDepartment)?.name || 'N/A'}
                </p>
                <p className="text-gray-300 text-sm">
                  Assigned to: {usersInDepartment.find(u => u._id === selectedUser)?.first_name} {usersInDepartment.find(u => u._id === selectedUser)?.last_name || 'Unassigned'}
                </p>
                <p className="text-gray-400 text-sm">
                  Transfer ID: {loginResponse.transferId || loginResponse._id || 'N/A'}
                </p>
              </div>
            )}
            
            <div className="flex justify-end">
              <button 
                onClick={onClose}
                className="px-3 py-1.5 bg-gradient-to-r from-cyan-500 to-blue-600 text-white rounded-lg hover:from-blue-600 hover:to-cyan-500 transition text-sm"
              >
                Close
              </button>
            </div>
          </>
        )}

        {status === 'error' && (
          <>
            <div className="bg-red-900/30 border border-red-700 rounded-lg p-2 mb-3">
              <div className="flex items-center">
                <svg className="w-4 h-4 text-red-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path>
                </svg>
                <p className="text-red-400 font-medium text-base">{message}</p>
              </div>
            </div>
            
            <div className="flex justify-end">
              <button 
                onClick={onClose}
                className="px-3 py-1.5 bg-gradient-to-r from-cyan-500 to-blue-600 text-white rounded-lg hover:from-blue-600 hover:to-cyan-500 transition text-sm"
              >
                Close
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default FileSentToLoginSection;
